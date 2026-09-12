const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

// ── Game constants ──────────────────────────────────────────────
const ARENA_WIDTH=375,ARENA_HEIGHT=700,PLAYER_SPEED=180,BULLET_SPEED=400;
const PLAYER_RADIUS=18,BULLET_RADIUS=6,BULLET_LIFETIME=2.0,FIRE_COOLDOWN=0.25;
const GAME_TICK_RATE=60,PORT=8090;
// Neon Blitz netcode (mirrors the standalone Expo app's server.ts): sim
// stays at GAME_TICK_RATE, but broadcasts go out at the much cheaper
// NETWORK_TICK_RATE as deltas instead of a full game_state every tick.
const NB_NETWORK_TICK_RATE=20;
const NB_RECONNECT_GRACE_MS=30*1000;
const SNAKE_GRID=20;
const PIC_TURN_TIME=80;
const SPAWN_POSITIONS=[
  {x:60,y:120},{x:315,y:120},{x:60,y:580},{x:315,y:580},
  {x:187,y:80},{x:187,y:620},{x:30,y:350},{x:345,y:350}
];

// ── Word Bomb syllable lists ─────────────────────────────────────
const BOMB_SYLLABLES={
  en:['pl','st','ch','sh','tr','bl','cr','dr','fr','gr','pr','br','cl','fl','gl','sl','sp','sw','th','wh','str','spr','spl','scr','ck','ng','nk','nt','nd','mp','sk','sm','sn','tw','ph','mb','rn','ss','tt','ll','ff','pp','mm','nn','ee','oo','an','at','in','on','un','en','ap','ar','al','ad'],
  zh:['an','en','in','un','ang','eng','ing','ong','ai','ei','ui','ao','ou','iu','ie','er']
};

const SCATTER_CATEGORIES = {
  en: [
    ['🐾 Animal','🍕 Food','🌆 City','🎬 Movie/Show','👟 Brand','🏠 Thing at Home','💼 Job/Career','🎵 Song/Artist','🏆 Sport','🌿 Nature/Plant'],
    ['🐾 Animal','🍕 Food','🌍 Country','🎮 Video Game','👚 Clothing Brand','🚗 Car Brand','🎭 Actor/Actress','📱 App/Website','🏅 Sport/Game','🍔 Fast Food Chain'],
    ['🦁 Wild Animal','🍜 Asian Food','🏙️ Capital City','📺 TV Show','💻 Tech Company','🏋️ Sport','🎤 Music Artist','👾 Video Game','🌊 Body of Water','🎂 Dessert'],
    ['🐶 Pet/Animal','🍰 Dessert','🏖️ Beach/Place','🎥 Movie Character','📚 School Subject','🏃 Exercise/Activity','🎵 Song Title','🖥️ Tech Brand','🌺 Flower/Plant','🍺 Drink']
  ],
  zh: [
    ['动物','食物','城市','电影/电视剧','品牌','家里的东西','职业','歌手/歌曲','运动','自然/植物'],
    ['野生动物','中国菜','国家','游戏','服装品牌','汽车品牌','演员','软件/网站','体育项目','快餐'],
    ['宠物','甜点','旅游地点','电影角色','学科','运动','歌曲名','科技公司','花/植物','饮料'],
    ['动物','水果','首都城市','电视节目','零食','运动明星','流行歌手','网络用语','山/河/湖','传统食物']
  ]
};
const LETTERS = 'BCDFGHJKLMNPRSTVW';

const QUIPLASH_PROMPTS = {
  en: [
    "The worst thing to find in your lunch: ___",
    "A terrible name for a pet: ___",
    "The next big TikTok trend will be: ___",
    "Something you shouldn't say on a first date: ___",
    "A rejected superhero power: ___",
    "The worst Spotify playlist name: ___",
    "A bad name for a restaurant: ___",
    "Something an AI should never be programmed to do: ___",
    "The most useless school subject that doesn't exist: ___",
    "A terrible wifi password: ___",
    "The worst app idea: ___",
    "Something that would make a terrible birthday gift: ___",
    "The worst possible slogan for a hospital: ___",
    "A job that definitely doesn't exist but should: ___",
    "The worst name for a band: ___",
    "A rejected name for a new country: ___",
    "The least heroic superpower: ___",
    "A terrible idea for a first date: ___",
    "Something you'd find in a suspicious vending machine: ___",
    "The worst thing to autocomplete to in a text to your boss: ___",
    "A bad idea for a school mascot: ___",
    "The world would be a better place if everyone just ___",
    "The worst thing to say at an interview: ___",
    "A bad life motto: ___",
    "The worst flavor of ice cream: ___",
    "Something you should never Google at work: ___",
    "A sign that a hotel is probably terrible: ___",
    "The worst celebrity to be stuck in an elevator with: ___",
    "A terrible name for a gym: ___",
    "The least romantic thing to say on a date: ___"
  ],
  zh: [
    "最糟糕的宠物名字：___",
    "不应该在第一次约会时说的话：___",
    "被拒绝的超级英雄能力：___",
    "最糟糕的餐厅名字：___",
    "最无用但应该存在的工作：___",
    "最差的乐队名字：___",
    "最奇怪的生日礼物：___",
    "医院最差的广告语：___",
    "最糟糕的wifi密码：___",
    "一个世界上没有但应该有的应用：___",
    "最糟糕的早餐食物：___",
    "如果每个人都___，世界会更美好",
    "面试时最不该说的话：___",
    "最差的人生格言：___",
    "最奇怪的冰淇淋口味：___",
    "酒店最差劲的服务：___",
    "最让人尴尬的自我介绍：___",
    "最差的约会地点：___",
    "最奇怪的学校社团：___",
    "最不浪漫的情话：___"
  ]
};

const CODENAMES_WORDS = {
  en: ['APPLE','BANK','BARK','BEACH','BELL','BOARD','BOOT','BRIDGE','BRUSH','BURN','BUTTON','CAMP','CAP','CARD','CAVE','CELL','CHAIN','CHANGE','CHARGE','CHINA','CHIP','CIRCLE','CITY','CLASS','CLOCK','CLOUD','COAT','CODE','COLD','COLUMN','COOK','COPPER','COTTON','COVER','CRANE','CUP','CURRENT','DANCE','DARK','DATE','DEAD','DEALER','DEEP','DEFAULT','DESERT','DIAMOND','DINOSAUR','DOCTOR','DOG','DOOR','DRAGON','DRAW','DREAM','DRESS','DRILL','DROP','DRUM','DUCK','DUST','EYE','FALL','FAN','FIELD','FILE','FIRE','FISH','FLAG','FLOOR','FLOW','FLOWER','FLY','FORCE','FOREST','FORK','FRAME','FRONT','FROST','GALAXY','GLASS','GOLD','GRASS','GREEN','GROUND','GUARD','GUIDE','HAND','HARD','HEAD','HIGH','HOME','HORN','HORSE','HOST','HOUSE','ICE','JAR','JET','KEY','KNIFE','KNIGHT','LAMP','LAND','LEAF','LIGHT','LIME','LINE','LION','LOCK','LOG','LONG','MAP','MARCH','MASK','MOON','MOUNTAIN','MOUSE','NAIL','NET','NEWS','NIGHT','NOTE','OCEAN','OLIVE','ORANGE','ORE','PALM','PEN','PINE','PIPE','PLANE','PLANT','PLATE','POINT','POOL','POST','POUND','POWER','PRESS','PRINT','RABBIT','RACE','RAIL','RAIN','ROCK','ROOT','ROSE','RUG','RULER','RUN','SAIL','SAND','SCALE','SEA','SEAL','SHADOW','SHARP','SHELL','SHIELD','SHIP','SHOE','SHOP','SILVER','SINK','SLATE','SNOW','SOIL','SPARK','SPELL','SPRING','STAGE','STAR','STEP','STORM','STREAM','STRIKE','SUN','SUPER','TABLE','TAIL','TICK','TIGER','TIN','TOWER','TRACK','TRAIL','TREE','VAULT','WAVE','WEB','WHEEL','WIND','WING','WOOD','YARD'],
  zh: ['苹果','银行','海滩','铃铛','桥梁','营地','帽子','洞穴','链条','中国','圆圈','城市','钟表','云朵','代码','铜','棉花','起重机','杯子','舞蹈','沙漠','钻石','医生','门','龙','梦想','钻头','鼓','眼睛','扇子','鱼','旗帜','花','飞行','森林','叉子','银河','玻璃','黄金','草地','手','头','家','马','房子','冰','关键','刀','灯','土地','叶子','光','狮子','锁','地图','月亮','山','钉子','网络','新闻','夜晚','海洋','橙子','手掌','笔','松树','管道','飞机','植物','盘子','泳池','力量','印刷','兔子','比赛','雨','岩石','玫瑰','地毯','帆','沙子','海','海豹','影子','壳','盾','船','鞋','银','土壤','火花','星星','风暴','阳光','桌子','老虎','塔','树','波浪','网','轮子','风','翅膀','木头']
};

// ── Trivia Questions ─────────────────────────────────────────────
const TRIVIA_QUESTIONS={
  en:{
    general:[
      {q:'What is the capital of Australia?',opts:['Sydney','Melbourne','Canberra','Brisbane'],a:2},
      {q:'How many sides does a hexagon have?',opts:['5','6','7','8'],a:1},
      {q:'What is the boiling point of water?',opts:['50°C','80°C','100°C','120°C'],a:2},
      {q:'Which planet is closest to the sun?',opts:['Venus','Mercury','Earth','Mars'],a:1},
      {q:'How many days in a week?',opts:['5','6','7','8'],a:2},
      {q:'What is the largest ocean?',opts:['Pacific','Atlantic','Indian','Arctic'],a:0},
      {q:'How many continents are on Earth?',opts:['5','6','7','8'],a:2},
      {q:'What is the longest river in the world?',opts:['Amazon','Nile','Mississippi','Yangtze'],a:1},
      {q:'What gas do plants absorb from air?',opts:['Oxygen','Carbon Dioxide','Nitrogen','Hydrogen'],a:1},
      {q:'What year did World War 2 end?',opts:['1943','1944','1945','1946'],a:2},
      {q:'What is the chemical symbol for gold?',opts:['Au','Ag','Fe','Cu'],a:0},
      {q:'Which is the largest planet in the solar system?',opts:['Saturn','Jupiter','Neptune','Uranus'],a:1},
      {q:'How many bones does the adult human body have?',opts:['106','206','306','406'],a:1},
      {q:'What year did the Titanic sink?',opts:['1910','1912','1914','1916'],a:1},
      {q:'What is the speed of light (approx)?',opts:['300 km/s','3,000 km/s','300,000 km/s','3,000,000 km/s'],a:2},
      {q:'Which country is the largest by area?',opts:['China','USA','Canada','Russia'],a:3},
      {q:'How many hours in a day?',opts:['12','24','36','48'],a:1},
      {q:'What is 15 × 15?',opts:['175','200','225','250'],a:2},
    ],
    science:[
      {q:'What is H2O?',opts:['Water','Salt','Sugar','Acid'],a:0},
      {q:'Which planet is known as the Red Planet?',opts:['Mars','Venus','Saturn','Jupiter'],a:0},
      {q:'What is the powerhouse of the cell?',opts:['Nucleus','Mitochondria','Chloroplast','Ribosome'],a:1},
      {q:'What is the chemical symbol for iron?',opts:['Fe','Ir','In','I'],a:0},
      {q:'How many chromosomes do humans have?',opts:['23','46','48','92'],a:1},
      {q:'What gas makes up most of Earth\'s atmosphere?',opts:['Oxygen','Nitrogen','CO2','Argon'],a:1},
      {q:'What is the atomic number of carbon?',opts:['6','12','14','16'],a:0},
      {q:'What is DNA short for?',opts:['Deoxyribonucleic Acid','Dimethyl Nucleic Acid','Dextrose Nitrogen Acid','Dual Nucleic Acid'],a:0},
      {q:'How many elements are in the periodic table?',opts:['98','108','118','128'],a:2},
      {q:'What type of wave is light?',opts:['Sound','Electromagnetic','Mechanical','Seismic'],a:1},
      {q:'What is the hardest natural substance?',opts:['Diamond','Titanium','Quartz','Platinum'],a:0},
      {q:'Which organ produces insulin?',opts:['Liver','Kidney','Pancreas','Spleen'],a:2},
      {q:'What force keeps planets in orbit?',opts:['Magnetism','Gravity','Friction','Nuclear'],a:1},
      {q:'What is the chemical formula for table salt?',opts:['NaCl','KCl','CaCl','MgCl'],a:0},
      {q:'What particle has no charge?',opts:['Proton','Electron','Neutron','Photon'],a:2},
      {q:'What is the speed of sound in air (approx)?',opts:['34 m/s','343 m/s','3430 m/s','34300 m/s'],a:1},
    ],
    history:[
      {q:'Who was the first US president?',opts:['George Washington','Thomas Jefferson','Abraham Lincoln','Ben Franklin'],a:0},
      {q:'When did the Berlin Wall fall?',opts:['1985','1987','1989','1991'],a:2},
      {q:'In what year did WW1 begin?',opts:['1912','1914','1916','1918'],a:1},
      {q:'Who wrote the Communist Manifesto?',opts:['Marx & Engels','Lenin & Trotsky','Stalin & Mao','Rousseau & Voltaire'],a:0},
      {q:'When did Columbus sail to the Americas?',opts:['1392','1492','1592','1692'],a:1},
      {q:'Which pharaoh built the Great Pyramid?',opts:['Tutankhamun','Ramesses II','Khufu','Cleopatra'],a:2},
      {q:'Who invented the telephone?',opts:['Edison','Alexander Graham Bell','Marconi','Tesla'],a:1},
      {q:'In what year was the first moon landing?',opts:['1965','1967','1969','1971'],a:2},
      {q:'What was the capital of the Roman Empire?',opts:['Athens','Carthage','Rome','Alexandria'],a:2},
      {q:'Who painted the Sistine Chapel ceiling?',opts:['Da Vinci','Raphael','Michelangelo','Botticelli'],a:2},
      {q:'First country to give women the right to vote?',opts:['USA','UK','New Zealand','Australia'],a:2},
      {q:'When did the French Revolution begin?',opts:['1785','1789','1793','1799'],a:1},
      {q:'Who was Napoleon\'s final battle against?',opts:['Russians','British & Prussians','Austrians','Spanish'],a:1},
      {q:'What year did India gain independence from Britain?',opts:['1945','1947','1949','1951'],a:1},
      {q:'Which empire was ruled by Genghis Khan?',opts:['Ottoman','Roman','Mongol','Byzantine'],a:2},
    ],
    popculture:[
      {q:'Which band performed "Bohemian Rhapsody"?',opts:['The Beatles','Rolling Stones','Queen','Led Zeppelin'],a:2},
      {q:'Who directed the movie "Titanic" (1997)?',opts:['Steven Spielberg','James Cameron','Christopher Nolan','Martin Scorsese'],a:1},
      {q:'What is Harry Potter\'s house?',opts:['Gryffindor','Slytherin','Ravenclaw','Hufflepuff'],a:0},
      {q:'Where is the TV show "Friends" set?',opts:['New York','Los Angeles','Chicago','Boston'],a:0},
      {q:'"Game of Thrones" is based on books by?',opts:['JRR Tolkien','George RR Martin','Stephen King','Terry Pratchett'],a:1},
      {q:'What color is The Hulk?',opts:['Red','Green','Blue','Purple'],a:1},
      {q:'Michael Jackson\'s "Thriller" was released in?',opts:['1980','1982','1984','1986'],a:1},
      {q:'"Breaking Bad" main character name?',opts:['Walter White','Jesse Pinkman','Hank Schrader','Saul Goodman'],a:0},
      {q:'Which company owns Marvel?',opts:['Disney','Warner Bros','Universal','Paramount'],a:0},
      {q:'"The Office" (US) is set in which city?',opts:['Seattle','Scranton','Portland','Providence'],a:1},
      {q:'Who played Black Widow in the MCU?',opts:['Scarlett Johansson','Jennifer Lawrence','Margot Robbie','Emma Stone'],a:0},
      {q:'"Fortnite" is developed by?',opts:['Activision','Epic Games','Ubisoft','Valve'],a:1},
      {q:'Which streaming service created "Stranger Things"?',opts:['HBO','Amazon','Netflix','Disney+'],a:2},
      {q:'What is the highest-grossing movie franchise?',opts:['Star Wars','Marvel Cinematic Universe','Harry Potter','James Bond'],a:1},
      {q:'"Squid Game" is from which country?',opts:['China','Japan','South Korea','Thailand'],a:2},
    ],
    sports:[
      {q:'How many players are in a football (soccer) team?',opts:['9','10','11','12'],a:2},
      {q:'Which country invented basketball?',opts:['USA','Canada','UK','Australia'],a:1},
      {q:'Who holds the record for most Olympic gold medals?',opts:['Michael Phelps','Usain Bolt','Carl Lewis','Mark Spitz'],a:0},
      {q:'How often is the FIFA World Cup held?',opts:['2 years','3 years','4 years','5 years'],a:2},
      {q:'Which Grand Slam tennis tournament is played on clay?',opts:['Australian Open','US Open','Roland Garros','Wimbledon'],a:2},
      {q:'How many strikes = a strikeout in baseball?',opts:['2','3','4','5'],a:1},
      {q:'How many rings are on the Olympic flag?',opts:['3','4','5','6'],a:2},
      {q:'Which country has won the most FIFA World Cups?',opts:['Germany','Argentina','Brazil','Italy'],a:2},
      {q:'What surface is Wimbledon played on?',opts:['Clay','Grass','Hard','Carpet'],a:1},
      {q:'Where were the first modern Olympics held?',opts:['London','Athens','Paris','Rome'],a:1},
      {q:'Which sport uses a puck?',opts:['Lacrosse','Field Hockey','Ice Hockey','Polo'],a:2},
      {q:'How many players per side in rugby union?',opts:['11','13','15','17'],a:2},
      {q:'How many holes in a standard golf round?',opts:['9','12','18','21'],a:2},
      {q:'Which country hosted the 2020 Summer Olympics?',opts:['China','Australia','Japan','France'],a:2},
      {q:'In which sport is a "hat trick" scored?',opts:['Baseball','Cricket','Football','All of the above'],a:3},
    ],
    gaming:[
      {q:'Who developed Minecraft?',opts:['Mojang','Epic Games','Valve','Nintendo'],a:0},
      {q:'What is the name of the hero in The Legend of Zelda?',opts:['Link','Zelda','Ganon','Impa'],a:0},
      {q:'Mario\'s main nemesis is?',opts:['Bowser','Wario','Donkey Kong','Waluigi'],a:0},
      {q:'What year was Pong released?',opts:['1962','1972','1982','1992'],a:1},
      {q:'"Call of Duty" is published by?',opts:['EA','Activision','Ubisoft','Bethesda'],a:1},
      {q:'What is the best-selling video game of all time?',opts:['Minecraft','Tetris','Grand Theft Auto V','Wii Sports'],a:0},
      {q:'"Portal" was developed by?',opts:['Valve','Epic','id Software','Bungie'],a:0},
      {q:'"GTA V" was released in?',opts:['2011','2013','2015','2017'],a:1},
      {q:'"Fortnite" is what type of game?',opts:['MOBA','Battle Royale','RTS','MMORPG'],a:1},
      {q:'PlayStation is made by?',opts:['Sony','Microsoft','Nintendo','Sega'],a:0},
      {q:'"Among Us" was developed by?',opts:['Innersloth','Mojang','Epic Games','Blizzard'],a:0},
      {q:'"Cyberpunk 2077" developer?',opts:['CD Projekt Red','Bethesda','EA','Rockstar'],a:0},
      {q:'"Half-Life" protagonist?',opts:['Gordon Freeman','Master Chief','Snake','Doomguy'],a:0},
      {q:'What does "RPG" stand for in gaming?',opts:['Role Playing Game','Rapid Play Game','Random Player Game','Real Play Game'],a:0},
      {q:'Which console introduced motion controls?',opts:['Xbox 360','PS3','Wii','GameCube'],a:2},
    ]
  },
  zh:{
    general:[
      {q:'澳大利亚的首都是哪里？',opts:['悉尼','墨尔本','堪培拉','布里斯班'],a:2},
      {q:'六边形有几条边？',opts:['5','6','7','8'],a:1},
      {q:'水的沸点是多少？',opts:['50°C','80°C','100°C','120°C'],a:2},
      {q:'离太阳最近的行星是？',opts:['金星','水星','地球','火星'],a:1},
      {q:'一周有几天？',opts:['5','6','7','8'],a:2},
      {q:'最大的海洋是？',opts:['太平洋','大西洋','印度洋','北冰洋'],a:0},
      {q:'地球上有几个大洲？',opts:['5','6','7','8'],a:2},
      {q:'世界最长的河流是？',opts:['亚马逊河','尼罗河','密西西比河','长江'],a:1},
      {q:'黄金的化学符号是？',opts:['Au','Ag','Fe','Cu'],a:0},
      {q:'太阳系中最大的行星是？',opts:['土星','木星','海王星','天王星'],a:1},
      {q:'成人身体有多少块骨头？',opts:['106','206','306','406'],a:1},
      {q:'泰坦尼克号在哪年沉没？',opts:['1910','1912','1914','1916'],a:1},
      {q:'面积最大的国家是？',opts:['中国','美国','加拿大','俄罗斯'],a:3},
      {q:'一天有多少小时？',opts:['12','24','36','48'],a:1},
      {q:'15 × 15 等于多少？',opts:['175','200','225','250'],a:2},
    ],
    science:[
      {q:'H2O 是什么？',opts:['水','盐','糖','酸'],a:0},
      {q:'哪颗行星被称为红色星球？',opts:['火星','金星','土星','木星'],a:0},
      {q:'细胞的能量工厂是？',opts:['细胞核','线粒体','叶绿体','核糖体'],a:1},
      {q:'铁的化学符号是？',opts:['Fe','Ir','In','I'],a:0},
      {q:'人类有多少条染色体？',opts:['23','46','48','92'],a:1},
      {q:'地球大气中含量最多的气体是？',opts:['氧气','氮气','二氧化碳','氩气'],a:1},
      {q:'碳的原子序数是？',opts:['6','12','14','16'],a:0},
      {q:'DNA 的全称是？',opts:['脱氧核糖核酸','双链核酸','去氧核苷酸','双螺旋分子'],a:0},
      {q:'元素周期表有多少种元素？',opts:['98','108','118','128'],a:2},
      {q:'光是哪种类型的波？',opts:['声波','电磁波','机械波','地震波'],a:1},
      {q:'最硬的天然物质是？',opts:['钻石','钛','石英','铂金'],a:0},
      {q:'哪个器官产生胰岛素？',opts:['肝脏','肾脏','胰腺','脾脏'],a:2},
      {q:'食盐的化学式是？',opts:['NaCl','KCl','CaCl','MgCl'],a:0},
      {q:'哪种粒子没有电荷？',opts:['质子','电子','中子','光子'],a:2},
      {q:'音速约为多少？',opts:['34 m/s','343 m/s','3430 m/s','34300 m/s'],a:1},
    ],
    history:[
      {q:'美国第一任总统是谁？',opts:['乔治·华盛顿','托马斯·杰斐逊','亚伯拉罕·林肯','本杰明·富兰克林'],a:0},
      {q:'柏林墙倒塌于哪一年？',opts:['1985','1987','1989','1991'],a:2},
      {q:'第一次世界大战在哪年爆发？',opts:['1912','1914','1916','1918'],a:1},
      {q:'《共产党宣言》是谁写的？',opts:['马克思和恩格斯','列宁和托洛茨基','斯大林和毛泽东','卢梭和伏尔泰'],a:0},
      {q:'哥伦布何年到达美洲？',opts:['1392','1492','1592','1692'],a:1},
      {q:'谁建造了大金字塔？',opts:['图坦卡蒙','拉美西斯二世','胡夫','克利奥帕特拉'],a:2},
      {q:'电话是谁发明的？',opts:['爱迪生','亚历山大·贝尔','马可尼','特斯拉'],a:1},
      {q:'第一次登月是哪一年？',opts:['1965','1967','1969','1971'],a:2},
      {q:'罗马帝国的首都是？',opts:['雅典','迦太基','罗马','亚历山大'],a:2},
      {q:'西斯廷教堂天花板是谁画的？',opts:['达芬奇','拉斐尔','米开朗基罗','波提切利'],a:2},
      {q:'法国大革命始于哪一年？',opts:['1785','1789','1793','1799'],a:1},
      {q:'印度何时获得独立？',opts:['1945','1947','1949','1951'],a:1},
      {q:'成吉思汗统治的是哪个帝国？',opts:['奥斯曼','罗马','蒙古','拜占庭'],a:2},
      {q:'二战结束于哪一年？',opts:['1943','1944','1945','1946'],a:2},
      {q:'中华人民共和国成立于哪一年？',opts:['1945','1947','1949','1951'],a:2},
    ],
    popculture:[
      {q:'哪支乐队演唱了"波西米亚狂想曲"？',opts:['披头士','滚石','皇后乐队','齐柏林飞船'],a:2},
      {q:'《哈利·波特》属于哪个学院？',opts:['格兰芬多','斯莱特林','拉文克劳','赫奇帕奇'],a:0},
      {q:'《权力的游戏》基于哪位作者的小说？',opts:['JRR托尔金','乔治RR马丁','史蒂芬金','特里普拉切特'],a:1},
      {q:'绿巨人浩克是什么颜色？',opts:['红色','绿色','蓝色','紫色'],a:1},
      {q:'《绝命毒师》主角叫什么？',opts:['沃尔特·怀特','杰西·平克曼','汉克·施拉德','索尔·古德曼'],a:0},
      {q:'"漫威"属于哪家公司？',opts:['迪士尼','华纳兄弟','环球','派拉蒙'],a:0},
      {q:'黑寡妇由谁扮演？',opts:['斯嘉丽·约翰逊','詹妮弗·劳伦斯','玛戈特·罗比','艾玛·斯通'],a:0},
      {q:'《陌生事物》由哪个流媒体平台出品？',opts:['HBO','亚马逊','Netflix','Disney+'],a:2},
      {q:'《鱿鱼游戏》来自哪个国家？',opts:['中国','日本','韩国','泰国'],a:2},
      {q:'"堡垒之夜"由谁开发？',opts:['Activision','Epic Games','Ubisoft','Valve'],a:1},
      {q:'《泰坦尼克号》（1997）的导演是谁？',opts:['斯皮尔伯格','詹姆斯·卡梅隆','诺兰','斯科塞斯'],a:1},
      {q:'哪位歌手的"颤栗"专辑最为知名？',opts:['猫王','迈克尔·杰克逊','麦当娜','大卫·鲍伊'],a:1},
      {q:'BTS来自哪个国家？',opts:['中国','日本','韩国','泰国'],a:2},
      {q:'《超级马里奥》是哪家公司的作品？',opts:['索尼','微软','任天堂','世嘉'],a:2},
      {q:'《复仇者联盟》系列有多少部？',opts:['2','3','4','5'],a:2},
    ],
    sports:[
      {q:'足球队每队有几名球员上场？',opts:['9','10','11','12'],a:2},
      {q:'篮球运动起源于哪个国家？',opts:['美国','加拿大','英国','澳大利亚'],a:1},
      {q:'奥运会多少年举办一次？',opts:['2年','3年','4年','5年'],a:2},
      {q:'哪个网球大满贯在红土上举行？',opts:['澳网','美网','法网','温网'],a:2},
      {q:'棒球中三振出局需要几次好球？',opts:['2','3','4','5'],a:1},
      {q:'奥运五环有几个环？',opts:['3','4','5','6'],a:2},
      {q:'哪个国家赢得了最多次世界杯？',opts:['德国','阿根廷','巴西','意大利'],a:2},
      {q:'温网用的是哪种场地？',opts:['红土','草地','硬地','地毯'],a:1},
      {q:'首届现代奥运会在哪里举行？',opts:['伦敦','雅典','巴黎','罗马'],a:1},
      {q:'冰球用的是什么？',opts:['球','冰球(puck)','羽毛球','橄榄球'],a:1},
      {q:'橄榄球联合会每队有多少人？',opts:['11','13','15','17'],a:2},
      {q:'高尔夫标准一轮有几个洞？',opts:['9','12','18','21'],a:2},
      {q:'2020年夏季奥运会在哪国举行？',opts:['中国','澳大利亚','日本','法国'],a:2},
      {q:'乒乓球起源于哪个国家？',opts:['中国','英国','美国','日本'],a:1},
      {q:'足球世界杯每几年举办一次？',opts:['2年','3年','4年','5年'],a:2},
    ],
    gaming:[
      {q:'《我的世界》是由谁开发的？',opts:['Mojang','Epic Games','Valve','任天堂'],a:0},
      {q:'《塞尔达传说》的主人公叫什么？',opts:['林克','塞尔达','盖侬','伊姆帕'],a:0},
      {q:'马里奥的主要对手是谁？',opts:['库巴','瓦里奥','大金刚','瓦路易吉'],a:0},
      {q:'《使命召唤》由谁发行？',opts:['EA','Activision','育碧','B社'],a:1},
      {q:'PlayStation是哪家公司的产品？',opts:['索尼','微软','任天堂','世嘉'],a:0},
      {q:'"堡垒之夜"是什么类型的游戏？',opts:['MOBA','大逃杀','RTS','MMORPG'],a:1},
      {q:'《GTA5》于哪年发行？',opts:['2011','2013','2015','2017'],a:1},
      {q:'《传送门》是由谁开发的？',opts:['Valve','Epic','id Software','Bungie'],a:0},
      {q:'《赛博朋克2077》的开发商是？',opts:['CD Projekt Red','B社','EA','R星'],a:0},
      {q:'RPG代表什么？',opts:['角色扮演游戏','快速游戏','随机游戏','真实游戏'],a:0},
      {q:'哪款游戏机引入了体感控制？',opts:['Xbox 360','PS3','Wii','GameCube'],a:2},
      {q:'《半条命》的主角是谁？',opts:['戈登·弗里曼','士官长','斯内克','毁灭战士'],a:0},
      {q:'史上最畅销的电子游戏是？',opts:['我的世界','俄罗斯方块','GTA5','Wii Sports'],a:0},
      {q:'《Among Us》由哪个团队开发？',opts:['Innersloth','Mojang','Epic','暴雪'],a:0},
      {q:'《英雄联盟》是哪家公司的产品？',opts:['拳头游戏','暴雪','EA','育碧'],a:0},
    ]
  }
};

// ── Pictionary word lists ─────────────────────────────────────────
const WORD_LISTS = {
  en: {
    easy: {
      animals: ['cat','dog','fish','bird','horse','lion','frog','duck','cow','bee','ant','pig','fox','wolf','bear','deer','owl','crab','turtle','shark'],
      food: ['cake','apple','rice','soup','bread','egg','milk','cookie','banana','burger','chips','salad','pasta','taco','sushi','pizza','waffle','mango','donut','steak'],
      objects: ['ball','book','cup','chair','clock','phone','key','hat','bag','door','lamp','shoe','pen','box','fork','knife','spoon','bed','window','tv'],
      nature: ['rain','sun','moon','star','tree','flower','cloud','river','lake','leaf','rock','sand','snow','fire','wind','sea','hill','grass','wave','cave'],
      actions: ['run','jump','eat','sleep','swim','dance','sing','draw','cook','walk','fly','laugh','cry','clap','wave','kick','throw','catch','read','write'],
      sports: ['soccer','tennis','golf','boxing','swimming','cycling','yoga','running','baseball','surfing','volleyball','skateboard','basketball','fishing','hiking','skiing','bowling','karate','chess','ping pong'],
      arts: ['guitar','piano','drum','painting','singing','drawing','dancing','pottery','acting','knitting','cooking','photography','writing','sculpting','sewing'],
      transport: ['car','bus','train','plane','boat','bike','taxi','truck','ship','van','scooter','subway','tram','ferry','ambulance'],
    },
    medium: {
      animals: ['penguin','dolphin','gorilla','peacock','crocodile','raccoon','squirrel','jellyfish','hedgehog','flamingo','kangaroo','cheetah','lobster','beaver','moose','toucan','llama','iguana','meerkat','porcupine'],
      food: ['avocado','strawberry','dumpling','croissant','burrito','pineapple','popcorn','cheesecake','pretzel','noodles','kebab','omelette','pancake','smoothie','casserole','fondue','brownie','quesadilla','fried rice','spring roll'],
      objects: ['umbrella','compass','lantern','scissors','backpack','hammock','thermometer','skateboard','calculator','violin','binoculars','typewriter','anchor','trampoline','chandelier','parachute','magnifying glass','escalator','periscope','lunchbox'],
      nature: ['volcano','tornado','rainbow','waterfall','glacier','avalanche','canyon','aurora','tsunami','desert','geyser','lagoon','swamp','blizzard','meteor','coral reef','whirlpool','dune','earthquake','lightning'],
      actions: ['juggling','skiing','climbing','surfing','fishing','knitting','diving','meditating','gardening','cycling','sculpting','weaving','sprinting','stretching','whispering','tiptoe','somersault','yawning','sneezing','bowing'],
      sports: ['volleyball','archery','gymnastics','bowling','badminton','lacrosse','cricket','rugby','curling','fencing','polo','rowing','weightlifting','triathlon','snorkeling','kayaking','parkour','bobsled','biathlon','pentathlon'],
      arts: ['saxophone','ballet','opera','sculpture','photography','graffiti','origami','cinema','orchestra','poetry','mosaic','calligraphy','tap dance','jazz','mural','puppet','theater','animation','comic','graphic design'],
      transport: ['submarine','helicopter','motorcycle','kayak','gondola','monorail','hovercraft','cable car','rickshaw','speedboat','glider','zeppelin','tugboat','dogsleds','jet ski','roller skates','parachute','hot air balloon','spacecraft','catamaran'],
    },
    hard: {
      animals: ['armadillo','narwhal','platypus','chameleon','axolotl','pangolin','okapi','quokka','capybara','mantis shrimp','binturong','fossa','saiga','olm','aye-aye','shoebill','kinkajou','dugong','tapir','serval'],
      food: ['bibimbap','baklava','ceviche','kimchi','poutine','shakshuka','rendang','tiramisu','bouillabaisse','pho','injera','pierogi','stroganoff','croquette','ratatouille','moussaka','gazpacho','gyoza','borscht','tagine'],
      objects: ['sextant','astrolabe','pantograph','theremin','didgeridoo','barometer','gyroscope','callipers','turntable','vuvuzela','sundial','loom','zoetrope','abacus','spectrometer','oscilloscope','harmonica','metronome','bellows','syringe'],
      nature: ['bioluminescence','permafrost','sinkhole','stalactite','thermocline','cumulonimbus','archipelago','moraine','isthmus','fjord','caldera','karst','mangrove','atoll','tundra','stratosphere','perigee','equinox','monsoon','benthic zone'],
      actions: ['levitating','ventriloquism','beatboxing','unicycling','tightrope walking','puppeteering','spelunking','skydiving','fire eating','yodeling','flyboarding','free diving','mime','freeclimbing','BASE jumping','busking','breakdancing','crowd surfing','contortion','parkour'],
      sports: ['biathlon','pentathlon','sepak takraw','hurling','bocce','falconry','speed skating','skeleton','luge','sumo','kendo','capoeira','kabaddi','lacrosse','polo','croquet','racquetball','canoe slalom','equestrian','synchronized swimming'],
      arts: ['theremin','harpsichord','marionette','fresco','lithograph','etching','papier-mache','glassblowing','batik','macrame','decoupage','pointillism','encaustic','marquetry','scrimshaw','shadow puppet','chiaroscuro','trompe loeil','illuminated manuscript','woodblock print'],
      transport: ['zeppelin','hydrofoil','funicular','maglev','tuk-tuk','rickshaw','dhow','trireme','bathyscaphe','hovercraft','snowcat','amphibious vehicle','paraglider','ultralight','gondola','punt','icebreaker','airship','cable car','dog sled'],
    },
  },
  zh: {
    easy: {
      animals: ['猫','狗','鱼','鸟','马','狮子','青蛙','鸭子','牛','蜜蜂','蚂蚁','猪','狐狸','狼','熊','鹿','猫头鹰','螃蟹','乌龟','鲨鱼'],
      food: ['蛋糕','苹果','米饭','汤','面包','鸡蛋','牛奶','饼干','香蕉','汉堡','薯片','沙拉','意面','玉米饼','寿司','披萨','华夫饼','芒果','甜甜圈','牛排'],
      objects: ['球','书','杯子','椅子','时钟','手机','钥匙','帽子','包','门','灯','鞋','笔','箱子','叉子','刀','勺子','床','窗户','电视'],
      nature: ['雨','太阳','月亮','星星','树','花','云','河流','湖','叶子','石头','沙子','雪','火','风','大海','山丘','草','浪','洞穴'],
      actions: ['跑步','跳跃','吃饭','睡觉','游泳','跳舞','唱歌','画画','做饭','走路','飞翔','大笑','哭泣','鼓掌','挥手','踢腿','投掷','接球','阅读','写字'],
      sports: ['足球','网球','高尔夫','拳击','游泳','骑行','瑜伽','跑步','棒球','冲浪','排球','滑板','篮球','钓鱼','登山','滑雪','保龄球','空手道','象棋','乒乓球'],
      arts: ['吉他','钢琴','鼓','绘画','唱歌','画图','跳舞','陶艺','表演','编织','烹饪','摄影','写作','雕塑','缝纫'],
      transport: ['汽车','公共汽车','火车','飞机','船','自行车','出租车','卡车','轮船','面包车','摩托车','地铁','有轨电车','渡船','救护车'],
    },
    medium: {
      animals: ['熊猫','海豚','猩猩','孔雀','鳄鱼','浣熊','松鼠','水母','刺猬','火烈鸟','袋鼠','猎豹','龙虾','河狸','驼鹿','巨嘴鸟','羊驼','鬣蜥','狐獴','豪猪'],
      food: ['牛油果','草莓','饺子','牛角包','墨西哥卷','菠萝','爆米花','芝士蛋糕','椒盐卷饼','面条','烤串','煎蛋卷','煎饼','冰沙','砂锅','奶酪火锅','布朗尼','墨西哥薄饼','炒饭','春卷'],
      objects: ['雨伞','指南针','灯笼','剪刀','背包','吊床','温度计','滑板','计算器','小提琴','双筒望远镜','打字机','船锚','蹦床','枝形吊灯','降落伞','放大镜','自动扶梯','潜望镜','饭盒'],
      nature: ['火山','龙卷风','彩虹','瀑布','冰川','雪崩','峡谷','极光','海啸','沙漠','间歇泉','泻湖','沼泽','暴风雪','流星','珊瑚礁','漩涡','沙丘','地震','闪电'],
      actions: ['杂耍','滑雪','攀岩','冲浪','钓鱼','编织','跳水','冥想','园艺','骑行','雕刻','编织布','短跑','伸展','耳语','踮脚走','翻跟斗','打哈欠','打喷嚏','鞠躬'],
      sports: ['排球','射箭','体操','保龄球','羽毛球','长曲棍球','板球','橄榄球','冰壶','击剑','马球','赛艇','举重','铁人三项','浮潜','皮划艇','跑酷','雪橇','现代五项','两项全能'],
      arts: ['萨克斯','芭蕾','歌剧','雕塑','摄影','涂鸦','折纸','电影','管弦乐','诗歌','马赛克','书法','踢踏舞','爵士乐','壁画','木偶','剧院','动画','漫画','平面设计'],
      transport: ['潜水艇','直升机','摩托车','皮艇','贡多拉','单轨铁路','气垫船','缆车','三轮车','快艇','滑翔机','飞艇','拖船','狗拉雪橇','摩托艇','轮滑鞋','降落伞','热气球','宇宙飞船','双体船'],
    },
    hard: {
      animals: ['犰狳','独角鲸','鸭嘴兽','变色龙','墨西哥钝口螈','穿山甲','霍加狓','短尾矮袋鼠','水豚','螳螂虾','熊狸','马岛獴','赛加羚羊','洞螈','指猴','鲸头鹳','蜜熊','儒艮','貘','薮猫'],
      food: ['石锅拌饭','果仁蜜饼','柠檬腌鱼','泡菜','奶酪薯条','沙克苏卡','仁当','提拉米苏','马赛鱼汤','越南河粉','英杰拉','波兰饺子','牛肉炖汤','可乐饼','普罗旺斯杂烩','穆萨卡','西班牙冷汤','日式煎饺','罗宋汤','摩洛哥炖菜'],
      objects: ['六分仪','星盘','缩放仪','特雷门琴','迪吉里杜管','气压计','陀螺仪','卡尺','转盘','呜呜祖拉','日晷','织布机','西洋镜','算盘','分光仪','示波器','口琴','节拍器','风箱','注射器'],
      nature: ['生物发光','永久冻土','天坑','钟乳石','温跃层','积雨云','群岛','冰碛石','地峡','峡湾','破火山口','喀斯特','红树林','环礁','苔原','平流层','近地点','分点','季风','深海带'],
      actions: ['悬浮','口技','节拍说唱','独轮车骑行','走钢丝','木偶表演','洞穴探险','跳伞','吃火','约德尔唱法','飞板冲浪','自由潜水','哑剧','徒手攀岩','定点跳伞','街头卖艺','霹雳舞','人群冲浪','柔术','跑酷'],
      sports: ['两项全能','现代五项','藤球','盖尔式足球','滚木球','驯鹰术','竞速滑冰','俯式冰橇','仰式冰橇','相扑','剑道','卡波耶拉','卡巴迪','长曲棍球','马球','槌球','壁球','激流回旋','马术','花样游泳'],
      arts: ['特雷门琴','大键琴','提线木偶','壁画','石版画','蚀刻版画','纸浆塑形','吹制玻璃','蜡染','蕾丝编织','剪贴画','点彩画','蜡画','镶嵌细工','骨雕','皮影戏','明暗对比法','错视画法','手抄本装饰','木版印刷'],
      transport: ['飞艇','水翼船','缆索铁路','磁悬浮','三轮摩托','人力车','独桅帆船','三列桨座战船','深潜器','气垫船','雪地车','两栖车辆','滑翔伞','超轻型飞机','贡多拉','平底船','破冰船','软式飞艇','缆车','狗拉雪橇'],
    },
  }
};

// ── Content Packs ────────────────────────────────────────────────────────────
const CONTENT_PACKS = {
  gaming: {
    name: '🎮 Gaming Pack',
    pro: false,
    trivia: {
      en: [
        {q:'Which game features a character named Master Chief?',opts:['Halo','Call of Duty','Gears of War','Battlefield'],a:0},
        {q:'What year was Minecraft first released?',opts:['2009','2011','2013','2007'],a:0},
        {q:'Which company made the PlayStation?',opts:['Microsoft','Nintendo','Sony','Sega'],a:2},
        {q:'What is the best-selling video game of all time?',opts:['GTA V','Tetris','Minecraft','Wii Sports'],a:2},
        {q:'In Among Us, what do Impostors do?',opts:['Complete tasks','Sabotage and kill crewmates','Find dead bodies','Vote players out'],a:1},
        {q:'Which battle royale game features a "Victory Royale"?',opts:['PUBG','Fortnite','Apex Legends','Warzone'],a:1},
        {q:'What game involves collecting creatures called Pokémon?',opts:['Digimon','Monster Hunter','Pokémon','Temtem'],a:2},
        {q:'What is Roblox primarily known as?',opts:['A shooter game','A game creation platform','A racing game','A mobile RPG'],a:1},
        {q:'Which game has the phrase "Do a barrel roll"?',opts:['F-Zero','Star Fox','Mario Kart','Sonic'],a:1},
        {q:'What colour is the "among us" default crewmate?',opts:['Red','Blue','Green','Yellow'],a:1},
        {q:'In Minecraft, what do you need to craft a torch?',opts:['Coal + Stick','Wood + Stone','Iron + Stick','Coal + Wood'],a:0},
        {q:'Which game studio made Overwatch?',opts:['EA','Activision','Blizzard','Ubisoft'],a:2},
        {q:'What is the main currency in Animal Crossing?',opts:['Gold','Bells','Coins','Nook Points'],a:1},
        {q:'How many players start in a standard Fortnite Battle Royale match?',opts:['50','75','100','150'],a:2},
        {q:'What game popularised the "battle pass" model?',opts:['Apex Legends','Fortnite','PUBG','Valorant'],a:1},
      ],
      zh: [
        {q:'哪款游戏以"大逃杀"模式为主？',opts:['我的世界','绝地求生','英雄联盟','守望先锋'],a:1},
        {q:'《原神》是哪家公司开发的？',opts:['腾讯','网易','米哈游','完美世界'],a:2},
        {q:'《英雄联盟》中每队有几名玩家？',opts:['3','4','5','6'],a:2},
        {q:'《我的世界》中，钻石矿石在哪一层最多？',opts:['Y=64','Y=16','Y=11','Y=0'],a:2},
        {q:'《Among Us》中，谁是内鬼？',opts:['宇航员','机器人','内鬼','船长'],a:2},
        {q:'Steam是哪家公司开发的平台？',opts:['微软','EA','Valve','育碧'],a:2},
        {q:'《王者荣耀》是哪种类型的游戏？',opts:['射击游戏','MOBA','角色扮演','策略游戏'],a:1},
        {q:'《绝地求生》最多几名玩家同时游戏？',opts:['50','75','100','150'],a:2},
      ]
    },
    pictionary: ['CONTROLLER','JOYSTICK','RESPAWN','HEADSHOT','LOOT BOX','BATTLE ROYALE','HEALTH BAR','BOSS FIGHT','POWER UP','CHECKPOINT','GAME OVER','INVENTORY','CRAFTING','SPAWN POINT','ACHIEVEMENT','LEADERBOARD','ESPORTS','STREAMER','LAG','GLITCH'],
    quiplash: {
      en: [
        'The worst name for a video game character: ___',
        'A terrible new game mechanic: ___',
        'Something you should never say to your teammate after losing: ___',
        'The worst excuse for rage quitting: ___',
        'A rejected DLC name: ___',
        'The least useful superpower in a video game: ___',
        'A terrible in-game item: ___',
        'What a noob would say: ___',
        'The worst loading screen tip: ___',
        'A bad video game tutorial message: ___',
      ],
      zh: [
        '最差劲的游戏角色名字：___',
        '最糟糕的游戏新机制：___',
        '输了之后绝对不能说的话：___',
        '最奇葩的退游理由：___',
        '最没用的游戏道具：___',
      ]
    },
    scatter: {
      en: ['🎮 Video Game','🕹️ Gaming Brand','👾 Game Character','🏆 Esports Team','🎯 Game Genre','📱 Mobile Game'],
      zh: ['游戏名称','游戏公司','游戏角色','游戏道具','游戏地图','电竞选手']
    },
    bomb: { en: ['st','cr','bl','gl','pl','tr','sp','sk'], zh: ['an','ing','ong','ai'] }
  },

  popculture: {
    name: '🎬 Pop Culture Pack',
    pro: false,
    trivia: {
      en: [
        {q:'Which streaming service created "Stranger Things"?',opts:['HBO','Netflix','Disney+','Amazon'],a:1},
        {q:'Who sang "Shape of You"?',opts:['Justin Bieber','Shawn Mendes','Ed Sheeran','Harry Styles'],a:2},
        {q:'What is the name of the fictional kingdom in "Frozen"?',opts:['Arendelle','Narnia','Eldorado','Avalon'],a:0},
        {q:'Which social media app is known for short videos?',opts:['Instagram','Twitter','TikTok','Snapchat'],a:2},
        {q:'Who played Iron Man in the Marvel films?',opts:['Chris Evans','Robert Downey Jr.','Chris Hemsworth','Mark Ruffalo'],a:1},
        {q:'What year did BTS debut?',opts:['2011','2012','2013','2014'],a:2},
        {q:'Which show features the phrase "Winter is coming"?',opts:['Vikings','The Witcher','Game of Thrones','Lord of the Rings'],a:2},
        {q:'What is the highest-grossing film of all time?',opts:['Avengers: Endgame','Avatar','Titanic','Star Wars'],a:1},
        {q:'What does "POV" stand for in social media?',opts:['Point of View','Part of Video','Post on Video','Place of Visit'],a:0},
        {q:'Which artist released the album "Midnights"?',opts:['Olivia Rodrigo','Taylor Swift','Billie Eilish','Ariana Grande'],a:1},
        {q:'What is the name of SpongeBob\'s best friend?',opts:['Squidward','Sandy','Patrick','Gary'],a:2},
        {q:'Which country does K-pop originate from?',opts:['Japan','China','South Korea','Thailand'],a:2},
        {q:'What app was Vine\'s replacement?',opts:['YouTube Shorts','Instagram Reels','TikTok','Triller'],a:2},
        {q:'Who is the most followed person on Instagram (2024)?',opts:['Kylie Jenner','Selena Gomez','Cristiano Ronaldo','Taylor Swift'],a:2},
        {q:'What show features a girl who goes to Hawkins Lab?',opts:['The OA','Dark','Stranger Things','Manifest'],a:2},
      ],
      zh: [
        {q:'BTS来自哪个国家？',opts:['日本','中国','韩国','泰国'],a:2},
        {q:'《流浪地球》是哪国的科幻电影？',opts:['美国','中国','韩国','日本'],a:1},
        {q:'TikTok的中国版叫什么？',opts:['微博','抖音','快手','B站'],a:1},
        {q:'哪位歌手被称为"周杰伦"？',opts:['刘德华','周杰伦','陈奕迅','林俊杰'],a:1},
        {q:'《哪吒之魔童降世》是哪一年上映的？',opts:['2017','2018','2019','2020'],a:2},
        {q:'微信是哪家公司开发的？',opts:['阿里巴巴','百度','腾讯','字节跳动'],a:2},
        {q:'《黑神话：悟空》主角是谁？',opts:['齐天大圣','天命人','猪八戒','沙悟净'],a:1},
        {q:'《延禧攻略》是哪个平台首播的？',opts:['腾讯视频','爱奇艺','优酷','B站'],a:1},
      ]
    },
    pictionary: ['STREAMING','VIRAL','INFLUENCER','MEME','SELFIE','STAN','BINGE WATCH','UNBOXING','COLLAB','GLOW UP','SLAY','NO CAP','LOWKEY','VIBE CHECK','CANCELLED','GHOSTING','SIDE HUSTLE','AESTHETIC','BESTIE','RENT FREE'],
    quiplash: {
      en: [
        'A rejected Netflix show title: ___',
        'The worst celebrity scandal: ___',
        'A TikTok trend that should never exist: ___',
        'What the next big social media platform will be called: ___',
        'The worst song lyric ever written: ___',
        'A terrible movie sequel nobody asked for: ___',
        'The least useful life advice from an influencer: ___',
        'A rejected K-pop group name: ___',
        'The worst comeback in celebrity beef: ___',
        'A shocking album name: ___',
      ],
      zh: [
        '最奇怪的网络流行语：___',
        '最差的明星绯闻：___',
        '不应该存在的抖音挑战：___',
        '最烂的国产电影续集：___',
        '最没用的网红建议：___',
      ]
    },
    scatter: {
      en: ['🎬 Movie/Show','🎵 Song/Artist','📱 Social Media App','🌟 Celebrity','🎤 K-pop Group','📺 Netflix Show'],
      zh: ['电影/电视剧','歌手/歌曲','社交媒体','明星','综艺节目','网红']
    },
    bomb: { en: ['tion','ing','ed','er','ly','ment'], zh: ['ai','ei','ao','ou','ing','ang'] }
  },

  nzau: {
    name: '🌏 NZ/AU Local Pack',
    pro: false,
    trivia: {
      en: [
        {q:'What is the capital city of New Zealand?',opts:['Auckland','Wellington','Christchurch','Hamilton'],a:1},
        {q:'What is the capital city of Australia?',opts:['Sydney','Melbourne','Canberra','Brisbane'],a:2},
        {q:'Which New Zealand bird is flightless and nocturnal?',opts:['Tui','Kiwi','Kakapo','Pukeko'],a:1},
        {q:'What does "sweet as" mean in NZ slang?',opts:['Sour','Great/Cool','Weird','Expensive'],a:1},
        {q:'What animal appears on the Australian coat of arms?',opts:['Koala and Wombat','Kangaroo and Emu','Platypus and Kookaburra','Dingo and Snake'],a:1},
        {q:'What is the Māori word for "hello"?',opts:['Haere ra','Kia ora','Aroha','Whānau'],a:1},
        {q:'Which NZ team are the "All Blacks"?',opts:['Cricket','Soccer','Rugby Union','Basketball'],a:2},
        {q:'What is the biggest city in Australia?',opts:['Melbourne','Canberra','Brisbane','Sydney'],a:3},
        {q:'What is a "dairy" in NZ?',opts:['A milk farm','A convenience store','A supermarket','A café'],a:1},
        {q:'What is Australia Day celebrated on?',opts:['26 January','26 March','26 June','26 October'],a:0},
        {q:'What is "Vegemite"?',opts:['A chocolate spread','A peanut butter brand','A yeast extract spread','A jam brand'],a:2},
        {q:'What NZ food is eaten at Christmas called a "Pav"?',opts:['Pavlova','Pavé','Pavlinka','Pavito'],a:0},
        {q:'What does "arvo" mean in Australian slang?',opts:['Morning','Afternoon','Evening','Weekend'],a:1},
        {q:'Which mountain is the highest in NZ?',opts:['Mount Ruapehu','Mount Cook/Aoraki','Mount Aspiring','Mount Taranaki'],a:1},
        {q:'What is NZ\'s national sport?',opts:['Cricket','Soccer','Rugby','Netball'],a:2},
      ],
      zh: [
        {q:'新西兰的首都是哪里？',opts:['奥克兰','惠灵顿','基督城','汉密顿'],a:1},
        {q:'澳大利亚的首都是哪里？',opts:['悉尼','墨尔本','堪培拉','布里斯班'],a:2},
        {q:'新西兰的国鸟叫什么？',opts:['图伊','几维鸟','卡卡波','普克科'],a:1},
        {q:'"All Blacks"是哪个运动队？',opts:['篮球队','板球队','橄榄球队','足球队'],a:2},
        {q:'澳大利亚标志性动物是什么？',opts:['考拉和树袋鼠','袋鼠和鸸鹋','鸭嘴兽和笑翠鸟','澳洲野狗和蛇'],a:1},
        {q:'新西兰毛利语"kia ora"是什么意思？',opts:['再见','你好','谢谢','没问题'],a:1},
        {q:'新西兰最高山是什么？',opts:['鲁阿佩胡山','库克山/奥拉基','阿斯帕林山','塔拉纳基山'],a:1},
        {q:'澳大利亚国庆日是哪天？',opts:['1月26日','3月26日','6月26日','10月26日'],a:0},
      ]
    },
    pictionary: ['PAVLOVA','VEGEMITE','MARMITE','JANDALS','CHILLY BIN','KUMARA','HOKEY POKEY','LAMINGTON','BUNNINGS','FLAT WHITE','LONG BLACK','BACH','TRAMPING','GUMBOOTS','ALL BLACKS','HAKA','HANGI','FEIJOA','MANUKA','POUNAMU'],
    quiplash: {
      en: [
        'Something only Kiwis would understand: ___',
        'The worst thing to happen at a Bunnings sausage sizzle: ___',
        'A rejected name for an NZ town: ___',
        'What Australians think NZ is famous for: ___',
        'The least New Zealand thing ever: ___',
        'A bad slogan for Tourism NZ: ___',
        'Something you\'d only find in a NZ dairy: ___',
        'The most Kiwi excuse for being late: ___',
        'A rejected name for the All Blacks: ___',
        'What a tourist gets wrong about NZ: ___',
      ],
      zh: [
        '来新西兰最奇怪的经历：___',
        '最不像新西兰的事情：___',
        '新西兰旅游最差的景点名：___',
        '澳洲人对新西兰的最大误解：___',
        '新西兰独有的奇怪美食：___',
      ]
    },
    scatter: {
      en: ['🌏 NZ City','🦘 Australian Animal','🏉 NZ/AU Sport','🍔 NZ/AU Food','🌿 Native Plant','🏔️ NZ Mountain'],
      zh: ['新西兰城市','澳洲动物','新西兰食物','毛利词汇','澳洲地标','新西兰名人']
    },
    bomb: { en: ['ck','nd','st','sh','wh','ng','ore','ure'], zh: ['ou','iao','ian','uan','ang','eng'] }
  },

  afterdark: {
    name: '🔞 After Dark Pack',
    pro: true,
    trivia: {
      en: [
        {q:'What does "Netflix and chill" actually mean in slang?',opts:['Watching Netflix alone','Romantic time together','Studying together','Cooking dinner'],a:1},
        {q:'Which card game is often played as a drinking game?',opts:['Snap','Kings','War','Go Fish'],a:1},
        {q:'What is "rizz" slang for?',opts:['Money','Charisma/charm','A type of food','Being angry'],a:1},
        {q:'What does "situationship" mean?',opts:['A complicated relationship with no label','A work situation','A housing situation','A friendship'],a:0},
        {q:'What is "ghosting" in dating?',opts:['Dressing as a ghost','Suddenly cutting off contact','Haunting someone\'s social media','Playing pranks'],a:1},
        {q:'What does "soft launch" mean on social media?',opts:['Releasing an app quietly','Subtly showing off a new partner','Posting a selfie','Starting a new job'],a:1},
        {q:'What is a "talking stage"?',opts:['Acting rehearsal','Early phase of getting to know someone romantically','Public speaking','A podcast'],a:1},
        {q:'What does FWB stand for?',opts:['Friends With Benefits','Fun Weekend Buddy','Friendly Work Banter','Free Wi-Fi Browsing'],a:0},
        {q:'What is "breadcrumbing" in dating?',opts:['Giving someone just enough attention to keep them interested','Cooking for someone','Sending a meal delivery','Leaving trails of hints'],a:0},
        {q:'What does "caught in 4K" mean?',opts:['Watching 4K TV','Being caught clearly doing something wrong','Taking a 4K photo','Gaming in 4K'],a:1},
        {q:'What is "body count" slang for?',opts:['Fitness score','Number of past romantic partners','Amount of sleep','Social media followers'],a:1},
        {q:'What does IYKYK stand for?',opts:['If You Know You Know','I Yield, Keep Your Kindness','Interact Your Karma Your Karma','It\'s Your Knowledge You Know'],a:0},
      ]
    },
    pictionary: ['FIRST DATE','BLIND DATE','WINGMAN','WALK OF SHAME','SITUATIONSHIP','TALKING STAGE','PLAYER','THIRST TRAP','RIZZ','RED FLAG','GREEN FLAG','SOFT LAUNCH','GHOSTING','BREADCRUMBING','LOVE BOMBING','SLIDE INTO DMs','SNEAKY LINK','BODY COUNT','CATFISH','TALKING STAGE'],
    quiplash: {
      en: [
        'The worst opening line on a dating app: ___',
        'A sign someone is a red flag: ___',
        'The worst thing to say on a first date: ___',
        'A terrible pick-up line: ___',
        'Something that immediately kills the vibe: ___',
        'The worst place to go on a first date: ___',
        'What men/women think about on dates but never say: ___',
        'A terrible first date activity: ___',
        'The least romantic thing to say: ___',
        'A bad excuse to cancel a date: ___',
        'The most cringe dating profile bio: ___',
        'The worst text to send at 2am: ___',
        'A terrible piece of relationship advice: ___',
        'What ghosting someone by text looks like: ___',
        'The worst pet name for a partner: ___',
      ],
      zh: [
        '最差的搭讪开场白：___',
        '第一次约会最不该做的事：___',
        '最糟糕的约会地点：___',
        '约会时绝对不能说的话：___',
        '最烂的分手理由：___',
        '最奇怪的情侣外号：___',
        '最差劲的暗示方式：___',
        '最让人冷场的话：___',
        '最差劲的交友软件简介：___',
        '凌晨两点发的最尴尬的短信：___',
      ]
    },
    scatter: {
      en: ['💘 Dating App Name','💔 Breakup Excuse','🚩 Red Flag','🌹 Romantic Gesture','💬 Pickup Line Word','😬 Awkward Date Thing'],
      zh: ['约会地点','分手理由','恋爱红旗','浪漫手势','搭讪话','尴尬约会场景']
    },
    bomb: { en: ['ove','iss','irt','ate','art','ong'], zh: ['ai','uan','iang','ao','en','ie'] }
  }
};

function getPackTrivia(packId, lang) {
  const pack = CONTENT_PACKS[packId];
  if (!pack || !pack.trivia) return [];
  return pack.trivia[lang] || pack.trivia.en || [];
}
function getPackPictionary(packId) {
  const pack = CONTENT_PACKS[packId];
  return pack?.pictionary || [];
}
function getPackQuiplash(packId, lang) {
  const pack = CONTENT_PACKS[packId];
  if (!pack?.quiplash) return [];
  return pack.quiplash[lang] || pack.quiplash.en || [];
}
function getPackScatter(packId, lang) {
  const pack = CONTENT_PACKS[packId];
  if (!pack?.scatter) return null;
  return pack.scatter[lang] || pack.scatter.en || null;
}

// ── Express + Socket.IO ─────────────────────────────────────────
const app=express();
const httpServer=http.createServer(app);
const io=new Server(httpServer,{cors:{origin:'*'},allowEIO3:true,transports:['websocket','polling']});

app.use((req,res,next)=>{res.header('Access-Control-Allow-Origin','*');next();});
app.get('/info',(req,res)=>{
  const ifaces=require('os').networkInterfaces();
  let localIp='unknown';
  for(const iface of Object.values(ifaces))
    for(const a of iface) if(a.family==='IPv4'&&!a.internal){localIp=a.address;break;}
  res.json({ip:localIp,port:PORT});
});
app.use(express.static(path.join(__dirname,'arcade-public')));
app.get('/{*splat}',(req,res)=>res.sendFile(path.join(__dirname,'arcade-public','index.html')));

// ── Rooms ────────────────────────────────────────────────────────
const rooms=new Map();

function genCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code=Array.from({length:5},()=>chars[Math.floor(Math.random()*chars.length)]).join(''); }
  while(rooms.has(code));
  return code;
}

function makeNeonBlitzState(){
  return {players:{},bullets:[],status:'lobby',round:1,winnerId:undefined,gameType:'neon_blitz',hostId:null};
}

function makePictionaryState(language='en',category='all',difficulty='easy',draws=1){
  return {
    players:{},status:'lobby',round:1,totalRounds:draws||1,
    drawerOrder:[],currentDrawerIndex:0,currentDrawerId:null,
    currentWord:null,wordChoices:[],timeLeft:PIC_TURN_TIME,
    drawHistory:[],correctGuessers:[],gameType:'pictionary',hostId:null,
    language,category,difficulty
  };
}

function makeWordBombState(language='en'){
  return {
    players:{},status:'lobby',gameType:'word_bomb',
    currentPlayerIndex:0,currentPlayerId:null,playerOrder:[],
    currentSyllable:null,timeLeft:10,round:1,
    language,hostId:null,
    wbCurrentTurnTime:10,lives:{}
  };
}

function makeTriviaState(language='en',category='general'){
  return {
    players:{},status:'lobby',gameType:'trivia',
    language,category,hostId:null,
    currentQuestion:null,questionIndex:0,totalQuestions:10,
    timeLeft:15,answers:{},usedQuestionIndices:[]
  };
}

function makeSnakeState(){
  return {
    players:{},status:'lobby',gameType:'snake',
    snakes:{},apples:[],gridW:SNAKE_GRID,gridH:SNAKE_GRID,
    hostId:null,tick:0
  };
}

function createRoom(gameType,options={}){
  const code=genCode();
  const {language='en',category='all',difficulty='easy',draws=1}=options;
  let gameState;
  if(gameType==='pictionary') gameState=makePictionaryState(language,category,difficulty,draws);
  else if(gameType==='word_bomb') gameState=makeWordBombState(language);
  else if(gameType==='trivia') gameState=makeTriviaState(language,category);
  else if(gameType==='snake') gameState=makeSnakeState();
  else gameState=makeNeonBlitzState();
  const room={
    code,gameType,hostId:null,
    gameState,
    inputs:{},cooldowns:{},bulletId:0,lastTick:Date.now(),
    picTimer:null,wbTimer:null,triviaTimer:null,
    usedWords:new Set(),
    readyPlayers:new Set(),
    // Neon Blitz only, harmless/unused for every other game type.
    lastBroadcastAt:0,lastBroadcastPlayers:{},lastBroadcastBulletIds:new Set(),
    lastProcessedSeq:{},pendingRemovals:{},neonHostPid:null
  };
  rooms.set(code,room);
  return room;
}

function deleteRoom(code){
  const room=rooms.get(code);
  if(!room) return;
  if(room.picTimer){clearInterval(room.picTimer);room.picTimer=null;}
  if(room.wbTimer){clearInterval(room.wbTimer);room.wbTimer=null;}
  if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
  for(const t of Object.values(room.pendingRemovals||{})) clearTimeout(t);
  rooms.delete(code);
}

// ── Neon Blitz physics ───────────────────────────────────────────
function dist(ax,ay,bx,by){return Math.sqrt((ax-bx)**2+(ay-by)**2);}

function tickRoom(room){
  const now=Date.now(),dt=Math.min((now-room.lastTick)/1000,0.05);
  room.lastTick=now;
  const gs=room.gameState;
  if(gs.status!=='playing') return;
  const alive=Object.values(gs.players).filter(p=>p.alive);
  for(const p of alive){
    const i=room.inputs[p.id]; if(!i) continue;
    p.x=Math.max(PLAYER_RADIUS,Math.min(ARENA_WIDTH-PLAYER_RADIUS,p.x+i.dx*PLAYER_SPEED*dt));
    p.y=Math.max(PLAYER_RADIUS,Math.min(ARENA_HEIGHT-PLAYER_RADIUS,p.y+i.dy*PLAYER_SPEED*dt));
    p.angle=i.angle;
    if(room.cooldowns[p.id]===undefined) room.cooldowns[p.id]=0;
    room.cooldowns[p.id]-=dt;
    if(i.firing&&room.cooldowns[p.id]<=0){
      room.cooldowns[p.id]=FIRE_COOLDOWN;
      const a=i.angle;
      gs.bullets.push({id:'b'+(room.bulletId++),ownerId:p.id,
        x:p.x+Math.cos(a)*PLAYER_RADIUS,y:p.y+Math.sin(a)*PLAYER_RADIUS,
        vx:Math.cos(a)*BULLET_SPEED,vy:Math.sin(a)*BULLET_SPEED,lifetime:BULLET_LIFETIME});
    }
  }
  const dead=new Set();
  for(const b of gs.bullets){
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.lifetime-=dt;
    if(b.lifetime<=0||b.x<0||b.x>ARENA_WIDTH||b.y<0||b.y>ARENA_HEIGHT){dead.add(b.id);continue;}
    for(const p of alive){
      if(p.id===b.ownerId) continue;
      if(dist(b.x,b.y,p.x,p.y)<PLAYER_RADIUS+BULLET_RADIUS){
        dead.add(b.id);p.lives--;
        if(p.lives<=0){
          p.alive=false;
          const killer=gs.players[b.ownerId];
          if(killer) killer.kills++;
          io.to(room.code).emit('player_died',{playerId:p.id,killerId:b.ownerId});
        }
        break;
      }
    }
  }
  gs.bullets=gs.bullets.filter(b=>!dead.has(b.id));
  const stillAlive=Object.values(gs.players).filter(p=>p.alive);
  if(stillAlive.length<=1&&alive.length>1){
    gs.status='round_end';
    const w=stillAlive[0];
    if(w){w.wins++;gs.winnerId=w.id;}
    const pub={...gs,hostId:room.hostId};
    io.to(room.code).emit('round_end',{gameState:pub});
    return; // full snapshot already sent; don't also emit a delta this tick
  }

  if(now-room.lastBroadcastAt>=1000/NB_NETWORK_TICK_RATE){
    room.lastBroadcastAt=now;
    broadcastNeonDelta(room);
    broadcastNeonAcks(room);
  }
}

// Call after any full game_state snapshot (join/create/new_round/reset/
// reconnect-driven resync) so the next delta diffs against a clean
// baseline instead of stale pre-snapshot values.
function resetNeonBroadcastBaseline(room){
  room.lastBroadcastPlayers={};
  room.lastBroadcastBulletIds=new Set();
  room.lastBroadcastAt=0;
}

// Per-player input_ack, targeted via the per-playerId room every neon_blitz
// socket joins (see create_room/join_room) — only the owning client cares
// about their own ack, so this stays off the room-wide delta payload.
function broadcastNeonAcks(room){
  for(const pid of Object.keys(room.gameState.players)){
    const seq=room.lastProcessedSeq[pid];
    if(seq!==undefined) io.to(pid).emit('input_ack',{seq});
  }
}

function broadcastNeonDelta(room){
  const gs=room.gameState;
  const playersDelta={};
  for(const p of Object.values(gs.players)){
    const prev=room.lastBroadcastPlayers[p.id];
    const x=Math.round(p.x),y=Math.round(p.y);
    const changed={};
    if(!prev||prev.x!==x) changed.x=x;
    if(!prev||prev.y!==y) changed.y=y;
    if(!prev||prev.angle!==p.angle) changed.angle=p.angle;
    if(!prev||prev.lives!==p.lives) changed.lives=p.lives;
    if(!prev||prev.alive!==p.alive) changed.alive=p.alive;
    if(!prev||prev.kills!==p.kills) changed.kills=p.kills;
    if(!prev||prev.wins!==p.wins) changed.wins=p.wins;
    if(Object.keys(changed).length>0) playersDelta[p.id]=changed;
    room.lastBroadcastPlayers[p.id]={x,y,angle:p.angle,lives:p.lives,alive:p.alive,kills:p.kills,wins:p.wins};
  }
  for(const id of Object.keys(room.lastBroadcastPlayers)){
    if(!gs.players[id]) delete room.lastBroadcastPlayers[id];
  }

  const currentBulletIds=new Set(gs.bullets.map(b=>b.id));
  const bulletsSpawned=gs.bullets
    .filter(b=>!room.lastBroadcastBulletIds.has(b.id))
    .map(b=>({...b,x:Math.round(b.x),y:Math.round(b.y)}));
  const bulletsRemoved=[...room.lastBroadcastBulletIds].filter(id=>!currentBulletIds.has(id));
  room.lastBroadcastBulletIds=currentBulletIds;

  if(Object.keys(playersDelta).length===0&&bulletsSpawned.length===0&&bulletsRemoved.length===0) return;
  io.to(room.code).emit('state_delta',{players:playersDelta,bulletsSpawned,bulletsRemoved});
}

// Fully removes a neon_blitz player (after their reconnect grace period
// expires, or if they never reconnect), reaping the room if that was the
// last player. Duplicates the small amount of generic-disconnect-path logic
// it needs (readyPlayers/host-transfer/player_left/game_state) rather than
// routing through the shared multi-game disconnect handler, so this stays
// fully isolated from the other 7 games' disconnect behavior.
function removeNeonPlayer(room,code,pid){
  const timer=room.pendingRemovals[pid];
  if(timer){clearTimeout(timer);delete room.pendingRemovals[pid];}
  const gs=room.gameState;
  const leftNick=gs.players[pid]?.nickname||'A player';
  room.readyPlayers.delete(pid);
  delete gs.players[pid];
  delete room.inputs[pid];
  delete room.cooldowns[pid];
  delete room.lastProcessedSeq[pid];
  io.to(code).emit('player_left',{name:leftNick});

  if(Object.keys(gs.players).length===0){deleteRoom(code);return;}

  if(room.hostId===pid||room.neonHostPid===pid){
    const remaining=Object.keys(gs.players);
    if(remaining.length>0){
      const newHostId=remaining[0];
      room.hostId=newHostId;
      room.neonHostPid=newHostId;
      gs.hostId=newHostId;
      room.readyPlayers.add(newHostId);
      io.to(code).emit('host_transferred',{newHostId,newHostName:gs.players[newHostId]?.nickname||'Player'});
    }
  }

  resetNeonBroadcastBaseline(room);
  io.to(code).emit('game_state',{...gs,hostId:room.hostId});
  const readyMap={};
  for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
  io.to(code).emit('ready_update',{readyMap});
}

setInterval(()=>{
  for(const room of rooms.values())
    if(room.gameType==='neon_blitz') tickRoom(room);
},1000/GAME_TICK_RATE);

// ── Snake game loop ──────────────────────────────────────────────
function spawnApple(gs){
  const occupied=new Set();
  for(const snake of Object.values(gs.snakes))
    for(const seg of snake.body) occupied.add(`${seg.x},${seg.y}`);
  for(const a of gs.apples) occupied.add(`${a.x},${a.y}`);
  let x,y,attempts=0;
  do{ x=Math.floor(Math.random()*gs.gridW); y=Math.floor(Math.random()*gs.gridH); attempts++; }
  while(occupied.has(`${x},${y}`)&&attempts<200);
  if(attempts<200) gs.apples.push({x,y});
}

function tickSnake(room){
  const gs=room.gameState;
  if(gs.status!=='playing') return;
  gs.tick++;
  const snakeIds=Object.keys(gs.snakes);
  const aliveIds=snakeIds.filter(id=>gs.snakes[id].alive);
  if(aliveIds.length===0) return;

  for(const id of aliveIds){
    const snake=gs.snakes[id];
    if(snake.pendingDir){
      const cur=snake.dir,pen=snake.pendingDir;
      if(!(cur.x===-pen.x&&cur.y===-pen.y)) snake.dir=pen;
      snake.pendingDir=null;
    }
    const head=snake.body[0];
    const newHead={x:head.x+snake.dir.x,y:head.y+snake.dir.y};
    if(newHead.x<0||newHead.x>=gs.gridW||newHead.y<0||newHead.y>=gs.gridH){
      snake.alive=false;
      io.to(room.code).emit('snake_died',{playerId:id});
      continue;
    }
    let ate=false;
    for(let i=0;i<gs.apples.length;i++){
      if(gs.apples[i].x===newHead.x&&gs.apples[i].y===newHead.y){
        gs.apples.splice(i,1);
        if(gs.players[id]) gs.players[id].score=(gs.players[id].score||0)+1;
        spawnApple(gs);
        ate=true; break;
      }
    }
    snake.body.unshift(newHead);
    if(!ate) snake.body.pop();
  }

  for(const id of aliveIds){
    if(!gs.snakes[id].alive) continue;
    const snake=gs.snakes[id];
    const head=snake.body[0];
    for(let i=1;i<snake.body.length;i++){
      if(snake.body[i].x===head.x&&snake.body[i].y===head.y){
        snake.alive=false; io.to(room.code).emit('snake_died',{playerId:id}); break;
      }
    }
    if(!gs.snakes[id].alive) continue;
    for(const otherId of snakeIds){
      if(otherId===id) continue;
      for(const seg of gs.snakes[otherId].body){
        if(seg.x===head.x&&seg.y===head.y){
          gs.snakes[id].alive=false; io.to(room.code).emit('snake_died',{playerId:id}); break;
        }
      }
      if(!gs.snakes[id].alive) break;
    }
  }

  const stillAlive=snakeIds.filter(id=>gs.snakes[id].alive);
  if(stillAlive.length<=1&&snakeIds.length>1){
    gs.status='game_end';
    const finalScores=Object.values(gs.players)
      .sort((a,b)=>(b.score||0)-(a.score||0))
      .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
    io.to(room.code).emit('snake_game_end',{finalScores});
    return;
  }
  io.to(room.code).emit('snake_state',{snakes:gs.snakes,apples:gs.apples,players:gs.players,tick:gs.tick});
}

setInterval(()=>{
  for(const room of rooms.values())
    if(room.gameType==='snake') tickSnake(room);
},100);

// ── Pictionary helpers ───────────────────────────────────────────
function pickWords(room,n=3){
  const gs=room.gameState;
  if(gs.customWords&&gs.customWords.length>=3){
    if(!room.usedWords) room.usedWords=new Set();
    let available=gs.customWords.filter(w=>!room.usedWords.has(w));
    if(available.length<n){room.usedWords.clear();available=[...gs.customWords];}
    const chosen=available.sort(()=>Math.random()-0.5).slice(0,n);
    chosen.forEach(w=>room.usedWords.add(w));
    return chosen;
  }
  const lang=gs.language||'en'; const cat=gs.category||'all'; const diff=gs.difficulty||'easy';
  const langLists=WORD_LISTS[lang]||WORD_LISTS.en;
  const diffLists=langLists[diff]||langLists.easy;
  let pool=cat==='all'?Object.values(diffLists).flat():(diffLists[cat]||Object.values(diffLists).flat());
  if(gs.pack){const packWords=getPackPictionary(gs.pack);if(packWords.length>0)pool=[...pool,...packWords];}
  if(!room.usedWords) room.usedWords=new Set();
  let available=pool.filter(w=>!room.usedWords.has(w));
  if(available.length<n){room.usedWords.clear();available=[...pool];}
  return available.sort(()=>Math.random()-0.5).slice(0,n);
}

function startPicTimer(room){
  if(room.picTimer) clearInterval(room.picTimer);
  room.picTimer=setInterval(()=>{
    const gs=room.gameState;
    if(gs.status!=='drawing'){clearInterval(room.picTimer);room.picTimer=null;return;}
    gs.timeLeft--;
    io.to(room.code).emit('pic_tick',{timeLeft:gs.timeLeft});
    if(gs.timeLeft<=0){clearInterval(room.picTimer);room.picTimer=null;endPicTurn(room);}
  },1000);
}

function endPicTurn(room){
  const gs=room.gameState;
  gs.status='round_end';
  const drawer=gs.players[gs.currentDrawerId];
  let drawerPoints=0;
  if(drawer&&gs.correctGuessers.length>0){
    drawerPoints=gs.correctGuessers.length*50;
    drawer.score=(drawer.score||0)+drawerPoints;
    const drawerSocket=io.sockets.sockets.get(gs.currentDrawerId);
    if(drawerSocket) drawerSocket.emit('pic_points_earned',{points:drawerPoints,word:gs.currentWord,round:gs.round,role:'drawer'});
  }
  const scores=Object.values(gs.players)
    .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
  const nextIdx=gs.currentDrawerIndex+1;
  const nextDrawerId=nextIdx<gs.drawerOrder.length?gs.drawerOrder[nextIdx]:null;
  io.to(room.code).emit('pic_round_end',{
    word:gs.currentWord,scores,nextDrawerId,
    round:gs.round,totalRounds:gs.totalRounds,
    currentDrawerIndex:gs.currentDrawerIndex,
    drawerOrderLength:gs.drawerOrder.length
  });
}

function advancePicTurn(room){
  const gs=room.gameState;
  gs.currentDrawerIndex++;
  if(gs.currentDrawerIndex>=gs.drawerOrder.length){
    gs.round++;gs.currentDrawerIndex=0;
    if(gs.round>gs.totalRounds){
      gs.status='game_end';
      const finalScores=Object.values(gs.players)
        .sort((a,b)=>(b.score||0)-(a.score||0))
        .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
      io.to(room.code).emit('pic_game_end',{finalScores});
      return;
    }
  }
  gs.currentDrawerId=gs.drawerOrder[gs.currentDrawerIndex];
  if(!gs.currentDrawerId||!gs.players[gs.currentDrawerId]){
    gs.drawerOrder=Object.keys(gs.players);
    gs.currentDrawerIndex=0;
    gs.currentDrawerId=gs.drawerOrder[0];
  }
  gs.status='choosing';gs.drawHistory=[];gs.correctGuessers=[];
  for(const p of Object.values(gs.players)) p.hasGuessed=false;
  const choices=pickWords(room,3);gs.wordChoices=choices;
  io.to(room.code).emit('pic_next_drawer',{
    drawerId:gs.currentDrawerId,
    drawerNickname:gs.players[gs.currentDrawerId]?.nickname||'',
    round:gs.round,totalRounds:gs.totalRounds
  });
  const drawerSocket=io.sockets.sockets.get(gs.currentDrawerId);
  if(drawerSocket) drawerSocket.emit('pic_choose_word_prompt',{choices});
}

// ── Word Bomb helpers ────────────────────────────────────────────
function startWordBombTurn(room){
  const gs=room.gameState;
  if(gs.status!=='playing') return;
  const syllables=BOMB_SYLLABLES[gs.language]||BOMB_SYLLABLES.en;
  gs.currentSyllable=syllables[Math.floor(Math.random()*syllables.length)];
  gs.timeLeft=Math.round(gs.wbCurrentTurnTime);
  io.to(room.code).emit('wb_turn_start',{
    currentPlayerId:gs.currentPlayerId,
    syllable:gs.currentSyllable,
    timeLimit:gs.timeLeft,
    players:gs.players,
    round:gs.round
  });
  if(room.wbTimer) clearInterval(room.wbTimer);
  room.wbTimer=setInterval(()=>{
    gs.timeLeft--;
    io.to(room.code).emit('wb_timer_tick',{timeLeft:gs.timeLeft,currentPlayerId:gs.currentPlayerId});
    if(gs.timeLeft<=0){
      clearInterval(room.wbTimer);room.wbTimer=null;
      const playerId=gs.currentPlayerId;
      gs.lives[playerId]=(gs.lives[playerId]||3)-1;
      io.to(room.code).emit('wb_player_eliminated',{
        playerId,nickname:gs.players[playerId]?.nickname||'',
        livesLeft:gs.lives[playerId],lives:gs.lives
      });
      if(gs.lives[playerId]<=0){
        io.to(room.code).emit('wb_player_eliminated',{playerId,nickname:gs.players[playerId]?.nickname||'',livesLeft:0,lives:gs.lives});
        const alivePlayers=gs.playerOrder.filter(id=>gs.players[id]&&(gs.lives[id]||0)>0);
        if(alivePlayers.length<=1){endWordBombGame(room);return;}
      }
      advanceWordBombTurn(room,true);
    }
  },1000);
}

function advanceWordBombTurn(room,afterElimination=false){
  const gs=room.gameState;
  const alivePlayers=gs.playerOrder.filter(id=>gs.players[id]&&(gs.lives[id]||0)>0);
  if(alivePlayers.length<=1){endWordBombGame(room);return;}
  let nextIdx=gs.playerOrder.indexOf(gs.currentPlayerId);
  do{
    nextIdx=(nextIdx+1)%gs.playerOrder.length;
  }while(!gs.players[gs.playerOrder[nextIdx]]||(gs.lives[gs.playerOrder[nextIdx]]||0)<=0);
  gs.currentPlayerIndex=nextIdx;
  gs.currentPlayerId=gs.playerOrder[nextIdx];
  if(!afterElimination){
    gs.wbCurrentTurnTime=Math.max(3,gs.wbCurrentTurnTime-0.5);
  }
  startWordBombTurn(room);
}

function endWordBombGame(room){
  const gs=room.gameState;
  gs.status='game_end';
  if(room.wbTimer){clearInterval(room.wbTimer);room.wbTimer=null;}
  const finalStandings=gs.playerOrder
    .filter(id=>gs.players[id])
    .sort((a,b)=>(gs.lives[b]||0)-(gs.lives[a]||0))
    .map(id=>({id,nickname:gs.players[id].nickname,color:gs.players[id].color,lives:gs.lives[id]||0}));
  io.to(room.code).emit('wb_game_end',{finalScores:finalStandings});
}

// ── Trivia helpers ───────────────────────────────────────────────
function startTriviaQuestion(room){
  const gs=room.gameState;
  if(gs.status!=='playing') return;
  if(gs.questionIndex>=gs.totalQuestions){endTriviaGame(room);return;}
  const lang=gs.language||'en';
  const cat=gs.category||'general';
  let questions=(TRIVIA_QUESTIONS[lang]||TRIVIA_QUESTIONS.en)[cat]||TRIVIA_QUESTIONS.en.general;
  if(gs.pack){const packQs=getPackTrivia(gs.pack,lang);if(packQs.length>0)questions=[...questions,...packQs];}
  if(!gs.usedQuestionIndices) gs.usedQuestionIndices=[];
  let available=questions.map((_,i)=>i).filter(i=>!gs.usedQuestionIndices.includes(i));
  if(available.length===0){gs.usedQuestionIndices=[];available=questions.map((_,i)=>i);}
  const qIdx=available[Math.floor(Math.random()*available.length)];
  gs.usedQuestionIndices.push(qIdx);
  const question=questions[qIdx];
  gs.currentQuestion={q:question.q,opts:question.opts,correctIndex:question.a};
  gs.answers={};
  gs.timeLeft=15;
  io.to(room.code).emit('trivia_question',{
    question:question.q,options:question.opts,
    questionNum:gs.questionIndex+1,totalQuestions:gs.totalQuestions,
    timeLimit:gs.timeLeft
  });
  if(room.triviaTimer) clearInterval(room.triviaTimer);
  room.triviaTimer=setInterval(()=>{
    gs.timeLeft--;
    io.to(room.code).emit('trivia_tick',{timeLeft:gs.timeLeft});
    if(gs.timeLeft<=0){clearInterval(room.triviaTimer);room.triviaTimer=null;revealTriviaAnswer(room);}
  },1000);
}

function revealTriviaAnswer(room){
  const gs=room.gameState;
  if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
  const correct=gs.currentQuestion.correctIndex;
  for(const [pid,ans] of Object.entries(gs.answers)){
    if(ans===correct&&gs.players[pid]) gs.players[pid].score=(gs.players[pid].score||0)+100;
  }
  const playerScores=Object.values(gs.players).map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
  io.to(room.code).emit('trivia_answer_reveal',{correctIndex:correct,scores:playerScores,answers:gs.answers});
  gs.questionIndex++;
  setTimeout(()=>{
    if(!rooms.has(room.code)||room.gameState.status!=='playing') return;
    if(gs.questionIndex>=gs.totalQuestions) endTriviaGame(room);
    else startTriviaQuestion(room);
  },3000);
}

function endTriviaGame(room){
  const gs=room.gameState;
  gs.status='game_end';
  if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
  const finalScores=Object.values(gs.players)
    .sort((a,b)=>(b.score||0)-(a.score||0))
    .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
  io.to(room.code).emit('trivia_game_end',{finalScores});
}

// ── Scattergories helpers ─────────────────────────────────────────
function startScatterRound(room){
  const gs=room.gameState;
  gs.currentRound++;
  gs.status='scatter_input';
  const lang=gs.language||'en';
  gs.currentLetter=LETTERS[Math.floor(Math.random()*LETTERS.length)];
  if(gs.pack){
    const packCats=getPackScatter(gs.pack,lang);
    if(packCats&&packCats.length>=6){gs.currentCategories=packCats;}
    else{const roundIdx=(gs.currentRound-1)%SCATTER_CATEGORIES[lang].length;gs.currentCategories=SCATTER_CATEGORIES[lang][roundIdx];}
  } else {
    const roundIdx=(gs.currentRound-1)%SCATTER_CATEGORIES[lang].length;
    gs.currentCategories=SCATTER_CATEGORIES[lang][roundIdx];
  }
  gs.roundAnswers={};
  gs.roundSubmitted=new Set();
  io.to(room.code).emit('scatter_round_start',{
    round:gs.currentRound,totalRounds:gs.totalRounds,
    letter:gs.currentLetter,categories:gs.currentCategories
  });
  gs.scatterTimer=setTimeout(()=>{
    if(room.gameState.status==='scatter_input') revealScatterAnswers(room);
  },90000);
}

function revealScatterAnswers(room){
  const gs=room.gameState;
  if(gs.scatterTimer){clearTimeout(gs.scatterTimer);gs.scatterTimer=null;}
  gs.status='scatter_reveal';
  const categories=gs.currentCategories;
  const allAnswers=gs.roundAnswers;
  const scoring=[];
  categories.forEach((cat,idx)=>{
    const catAnswers={};
    Object.entries(allAnswers).forEach(([sid,answers])=>{
      const ans=(answers[idx]||'').trim().toLowerCase();
      if(!ans) return;
      if(!catAnswers[ans]) catAnswers[ans]=[];
      catAnswers[ans].push(sid);
    });
    scoring.push(catAnswers);
  });
  const roundPoints={};
  Object.keys(gs.players).forEach(sid=>{roundPoints[sid]=0;});
  categories.forEach((cat,idx)=>{
    const catAnswers=scoring[idx];
    Object.entries(catAnswers).forEach(([ans,sids])=>{
      const pts=sids.length===1?2:1;
      sids.forEach(sid=>{if(roundPoints[sid]!==undefined) roundPoints[sid]+=pts;});
    });
  });
  const teamsData=room.teams?{red:[...room.teams.red],blue:[...room.teams.blue]}:null;
  Object.entries(roundPoints).forEach(([sid,pts])=>{
    if(gs.players[sid]) gs.players[sid].score=(gs.players[sid].score||0)+pts;
    if(teamsData){
      if(teamsData.red.includes(sid)) room.teamScores.red+=pts;
      else if(teamsData.blue.includes(sid)) room.teamScores.blue+=pts;
    }
  });
  io.to(room.code).emit('scatter_reveal',{
    letter:gs.currentLetter,categories:gs.currentCategories,
    allAnswers:gs.roundAnswers,scoring,roundPoints,
    teamScores:room.teamScores,players:gs.players
  });
  setTimeout(()=>{
    if(!rooms.has(room.code)) return;
    if(gs.currentRound>=gs.totalRounds) endScatterGame(room);
    else startScatterRound(room);
  },10000);
}

function endScatterGame(room){
  const gs=room.gameState;
  gs.status='game_end';
  const finalScores=Object.values(gs.players).sort((a,b)=>(b.score||0)-(a.score||0));
  const winner=room.teamScores.red>room.teamScores.blue?'red':room.teamScores.red<room.teamScores.blue?'blue':'tie';
  io.to(room.code).emit('scatter_game_end',{finalScores,teamScores:room.teamScores,winner});
}

// ── Quiplash helpers ──────────────────────────────────────────────
function startQuiplashRound(room){
  const gs=room.gameState;
  gs.currentRound++;
  gs.status='quiplash_submit';
  gs.roundAnswers={};
  gs.votes={};
  gs.roundSubmitted=new Set();
  gs.roundVoted=new Set();
  const lang=gs.language||'en';
  let prompts=QUIPLASH_PROMPTS[lang]||QUIPLASH_PROMPTS.en;
  if(gs.pack){const packPrompts=getPackQuiplash(gs.pack,lang);if(packPrompts.length>0)prompts=[...prompts,...packPrompts];}
  if(!gs.usedPrompts) gs.usedPrompts=new Set();
  const available=prompts.filter((_,i)=>!gs.usedPrompts.has(i));
  const idx=available.length>0
    ?prompts.indexOf(available[Math.floor(Math.random()*available.length)])
    :Math.floor(Math.random()*prompts.length);
  gs.usedPrompts.add(idx);
  gs.currentPrompt=prompts[idx];
  const isLastRound=gs.currentRound===gs.totalRounds;
  io.to(room.code).emit('quiplash_prompt',{
    round:gs.currentRound,totalRounds:gs.totalRounds,
    prompt:gs.currentPrompt,isLastRound,timeLimit:60
  });
  gs.quiplashTimer=setTimeout(()=>{
    if(room.gameState.status==='quiplash_submit') startQuiplashVoting(room);
  },60000);
}

function startQuiplashVoting(room){
  const gs=room.gameState;
  if(gs.quiplashTimer){clearTimeout(gs.quiplashTimer);gs.quiplashTimer=null;}
  gs.status='quiplash_vote';
  const answers=Object.entries(gs.roundAnswers).map(([sid,ans])=>({sid,ans}));
  for(let i=answers.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [answers[i],answers[j]]=[answers[j],answers[i]];
  }
  gs.shuffledAnswers=answers;
  io.to(room.code).emit('quiplash_vote_start',{
    prompt:gs.currentPrompt,
    answers:answers.map((a,i)=>({idx:i,ans:a.ans}))
  });
  // Privately tell each player which answer index is theirs
  answers.forEach((a,i)=>{ io.to(a.sid).emit('quiplash_your_answer_idx',{idx:i}); });
  gs.voteTimer=setTimeout(()=>{
    if(room.gameState.status==='quiplash_vote') revealQuiplashResults(room);
  },30000);
}

function revealQuiplashResults(room){
  const gs=room.gameState;
  if(gs.voteTimer){clearTimeout(gs.voteTimer);gs.voteTimer=null;}
  gs.status='quiplash_reveal';
  const isLastRound=gs.currentRound===gs.totalRounds;
  const multiplier=isLastRound?2:1;
  const voteCounts={};
  gs.shuffledAnswers.forEach((_,i)=>{voteCounts[i]=0;});
  Object.values(gs.votes).forEach(idx=>{if(voteCounts[idx]!==undefined) voteCounts[idx]++;});
  const revealAnswers=gs.shuffledAnswers.map((a,i)=>{
    const pts=voteCounts[i]*100*multiplier;
    if(gs.players[a.sid]){
      gs.players[a.sid].score=(gs.players[a.sid].score||0)+pts;
    }
    if(room.teams){
      if(room.teams.red.has(a.sid)) room.teamScores.red+=pts;
      else if(room.teams.blue.has(a.sid)) room.teamScores.blue+=pts;
    }
    return{ans:a.ans,sid:a.sid,nickname:gs.players[a.sid]?.nickname||'?',color:gs.players[a.sid]?.color||'#fff',votes:voteCounts[i],pts};
  });
  io.to(room.code).emit('quiplash_reveal',{
    prompt:gs.currentPrompt,answers:revealAnswers,
    isLastRound,teamScores:room.teamScores,players:gs.players
  });
  setTimeout(()=>{
    if(!rooms.has(room.code)) return;
    if(gs.currentRound>=gs.totalRounds) endQuiplashGame(room);
    else startQuiplashRound(room);
  },8000);
}

function endQuiplashGame(room){
  const gs=room.gameState;
  gs.status='game_end';
  const finalScores=Object.values(gs.players).sort((a,b)=>(b.score||0)-(a.score||0));
  const winner=room.teamScores.red>room.teamScores.blue?'red':room.teamScores.red<room.teamScores.blue?'blue':'tie';
  io.to(room.code).emit('quiplash_game_end',{finalScores,teamScores:room.teamScores,winner});
}

// ── Codenames helpers ─────────────────────────────────────────────
function startCodenamesGame(room){
  const gs=room.gameState;
  gs.status='codenames_playing';
  const lang=gs.language||'en';
  const pool=[...CODENAMES_WORDS[lang]];
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
  gs.words=pool.slice(0,25);
  const keyArr=[...Array(9).fill('red'),...Array(8).fill('blue'),...Array(7).fill('neutral'),'assassin'];
  for(let i=keyArr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[keyArr[i],keyArr[j]]=[keyArr[j],keyArr[i]];}
  gs.keyCard=keyArr;
  gs.revealed=Array(25).fill(false);
  gs.currentTeam='red';
  gs.wordsFound={red:0,blue:0};
  gs.clue=null;
  gs.guessesRemaining=0;
  const spymasters={};
  ['red','blue'].forEach(team=>{
    const members=[...room.teams[team]];
    if(members.length>0) spymasters[team]=members[0];
  });
  gs.spymasters=spymasters;
  const publicState={
    words:gs.words,revealed:gs.revealed,keyCard:gs.revealed.map(()=>null),
    currentTeam:gs.currentTeam,spymasters:gs.spymasters,
    wordsFound:gs.wordsFound,clue:null,guessesRemaining:0,
    teams:{red:[...room.teams.red],blue:[...room.teams.blue]}
  };
  io.to(room.code).emit('codenames_start',publicState);
  Object.entries(spymasters).forEach(([team,sid])=>{
    io.to(sid).emit('codenames_spymaster_key',{keyCard:gs.keyCard,yourTeam:team});
  });
  io.to(room.code).emit('codenames_turn',{team:'red',phase:'give_clue',spymaster:spymasters.red});
}

function switchCodenamesTeam(room){
  const gs=room.gameState;
  gs.currentTeam=gs.currentTeam==='red'?'blue':'red';
  gs.clue=null;
  gs.guessesRemaining=0;
  io.to(room.code).emit('codenames_turn',{
    team:gs.currentTeam,phase:'give_clue',spymaster:gs.spymasters[gs.currentTeam]
  });
}

// ── Game start helper ────────────────────────────────────────────
function actuallyStartGame(room){
  const gs=room.gameState;
  if(room.gameType==='neon_blitz'){
    gs.status='playing';room.lastTick=Date.now();
    io.to(room.code).emit('game_started',{gameState:{...gs,hostId:room.hostId}});
  } else if(room.gameType==='pictionary'){
    gs.drawerOrder=Object.keys(gs.players);
    gs.currentDrawerIndex=0;gs.currentDrawerId=gs.drawerOrder[0];
    gs.status='choosing';
    for(const p of Object.values(gs.players)){p.score=0;p.hasGuessed=false;}
    const choices=pickWords(room,3);gs.wordChoices=choices;
    io.to(room.code).emit('pic_game_started',{gameState:{...gs,currentWord:null,hostId:room.hostId},hostId:room.hostId});
    const drawerSocket=io.sockets.sockets.get(gs.currentDrawerId);
    if(drawerSocket) drawerSocket.emit('pic_choose_word_prompt',{choices});
  } else if(room.gameType==='word_bomb'){
    gs.playerOrder=Object.keys(gs.players);
    gs.currentPlayerIndex=0;gs.currentPlayerId=gs.playerOrder[0];
    gs.lives={};
    for(const id of gs.playerOrder) gs.lives[id]=3;
    gs.wbCurrentTurnTime=10;gs.status='playing';
    io.to(room.code).emit('wb_game_started',{gameState:{...gs,hostId:room.hostId}});
    startWordBombTurn(room);
  } else if(room.gameType==='trivia'){
    gs.status='playing';gs.questionIndex=0;gs.usedQuestionIndices=[];
    for(const p of Object.values(gs.players)) p.score=0;
    io.to(room.code).emit('trivia_started',{gameState:{...gs,hostId:room.hostId}});
    startTriviaQuestion(room);
  } else if(room.gameType==='snake'){
    gs.status='playing';
    const playerIds=Object.keys(gs.players);
    const startPositions=[
      {x:2,y:2},{x:17,y:2},{x:2,y:17},{x:17,y:17},
      {x:10,y:2},{x:10,y:17},{x:2,y:10},{x:17,y:10}
    ];
    const startDirs=[
      {x:1,y:0},{x:-1,y:0},{x:1,y:0},{x:-1,y:0},
      {x:1,y:0},{x:-1,y:0},{x:1,y:0},{x:-1,y:0}
    ];
    playerIds.forEach((id,idx)=>{
      const pos={...startPositions[idx%8]};
      const dir={...startDirs[idx%8]};
      gs.snakes[id]={body:[{x:pos.x,y:pos.y},{x:pos.x-dir.x,y:pos.y-dir.y}],dir,pendingDir:null,alive:true};
    });
    for(let i=0;i<3;i++) spawnApple(gs);
    io.to(room.code).emit('snake_started',{snakes:gs.snakes,apples:gs.apples,players:gs.players,gridW:gs.gridW,gridH:gs.gridH});
  } else if(room.gameType==='scattergories'){
    startScatterRound(room);
  } else if(room.gameType==='quiplash'){
    gs.usedPrompts=new Set();
    startQuiplashRound(room);
  } else if(room.gameType==='codenames'){
    startCodenamesGame(room);
  }
}

// ── Socket.IO ────────────────────────────────────────────────────
io.on('connection',socket=>{

  socket.on('create_room',({gameType,nickname,color,language,category,difficulty,draws,customWords,pack,isPro,playerId})=>{
    let options={};
    if(gameType==='pictionary') options={language:language||'en',category:category||'all',difficulty:difficulty||'easy',draws:draws||1,customWords:customWords||[],pack:pack||null};
    else if(gameType==='word_bomb') options={language:language||'en'};
    else if(gameType==='trivia') options={language:language||'en',category:category||'general',pack:pack||null};
    else if(gameType==='scattergories') options={language:language||'en',totalRounds:4,pack:pack||null};
    else if(gameType==='quiplash') options={language:language||'en',totalRounds:5,pack:pack||null};
    else if(gameType==='codenames') options={language:language||'en'};
    // Free tier round limits
    if(!isPro && gameType==='scattergories') options.totalRounds=Math.min(options.totalRounds||4,3);
    if(!isPro && gameType==='quiplash') options.totalRounds=Math.min(options.totalRounds||5,3);
    const room=createRoom(gameType,options);
    room.isPro=!!isPro;
    if(['scattergories','quiplash','codenames'].includes(gameType)){
      room.teams={red:new Set(),blue:new Set()};
      room.teamScores={red:0,blue:0};
    }
    room.hostId=socket.id;
    socket.data.roomCode=room.code;
    socket.data.playerId=socket.id;
    socket.join(room.code);
    const gs=room.gameState;
    gs.hostId=room.hostId;
    room.readyPlayers.add(socket.id);
    if(gameType==='neon_blitz'){
      // Persistent per-device id (not socket.id) so a reconnect later resumes
      // this player instead of appearing new. A brand-new room never has an
      // existing player to reconnect to, so this is always the fresh-join path.
      const pid=playerId||socket.id;
      socket.data.playerId=pid;
      socket.join(pid); // per-player room, used to target input_ack at just this client
      room.neonHostPid=pid; // tracks host by persistent id so a reconnecting host regains host_id below
      const sp=SPAWN_POSITIONS[0];
      gs.players[pid]={id:pid,nickname:nickname||'PILOT',color:color||'#00FFFF',
        x:sp.x,y:sp.y,angle:0,lives:3,kills:0,wins:0,alive:true};
      room.inputs[pid]={dx:0,dy:0,angle:0,firing:false,seq:0};
      resetNeonBroadcastBaseline(room);
    } else {
      gs.players[socket.id]={id:socket.id,nickname:nickname||'PLAYER',color:color||'#00FFFF',score:0,hasGuessed:false};
    }
    if(gameType==='scattergories'){
      gs.language=options.language;
      gs.totalRounds=options.totalRounds||4;
      gs.currentRound=0;
      gs.teamScores={red:0,blue:0};
    } else if(gameType==='quiplash'){
      gs.language=options.language;
      gs.totalRounds=options.totalRounds||5;
      gs.currentRound=0;
      gs.teamScores={red:0,blue:0};
      gs.usedPrompts=new Set();
    } else if(gameType==='codenames'){
      gs.language=options.language;
      gs.teamScores={red:0,blue:0};
    }
    if(gameType==='pictionary'){
      gs.customWords=options.customWords||[];
      gs.hasCustomWords=(gs.customWords.length>0);
    }
    gs.pack=options.pack||null;
    socket.emit('room_created',{code:room.code,gameType,gameState:{...gs},hostId:room.hostId,
      language:gs.language,category:gs.category,difficulty:gs.difficulty,pack:gs.pack});
  });

  socket.on('join_room',({code,nickname,color,playerId})=>{
    const room=rooms.get((code||'').toUpperCase().trim());
    if(!room){socket.emit('room_error',{message:'Room not found. Check the code and try again.'});return;}
    const gs=room.gameState;
    // A matching persistent playerId already present in a neon_blitz room
    // means this is a reconnect (grace-period rejoin, or socket.io's own
    // automatic reconnection after a network drop) — let it through the
    // lobby-only/capacity gates below, which exist to stop new players from
    // joining mid-match, not to block someone already in the match.
    const neonExisting=(room.gameType==='neon_blitz'&&playerId)?gs.players[playerId]:null;
    if(gs.status!=='lobby'&&!neonExisting){
      socket.emit('room_error',{message:'Game already in progress'});return;
    }
    if(gs.status==='game_end'){
      socket.emit('room_error',{message:'Game has ended. Ask the host to play again.'});return;
    }
    const maxPlayers=room.isPro?20:6;
    if(!neonExisting&&Object.keys(gs.players).length>=maxPlayers){
      socket.emit('room_error',{message:`Room is full (${maxPlayers} players max${!room.isPro?' · Host needs Pro for up to 20':''})`});
      return;
    }
    socket.data.roomCode=room.code;
    socket.data.playerId=socket.id;
    socket.join(room.code);
    if(room.gameType==='neon_blitz'){
      const pid=playerId||socket.id;
      socket.data.playerId=pid;
      socket.join(pid);
      const pendingTimer=room.pendingRemovals[pid];
      if(pendingTimer){clearTimeout(pendingTimer);delete room.pendingRemovals[pid];}
      if(neonExisting){
        // Reconnect: keep lives/kills/wins/position, just refresh identity
        // fields and unfreeze their input.
        neonExisting.nickname=nickname||neonExisting.nickname;
        neonExisting.color=color||neonExisting.color;
        room.inputs[pid]={dx:0,dy:0,angle:neonExisting.angle,firing:false,seq:room.lastProcessedSeq[pid]||0};
        if(room.neonHostPid===pid){
          // They were the host before disconnecting — regain host_id under
          // the new socket.id so host-gated actions (start/stop) work again.
          room.hostId=socket.id;
          gs.hostId=socket.id;
          room.readyPlayers.add(socket.id);
        }
      } else {
        const idx=Object.keys(gs.players).length;
        const sp=SPAWN_POSITIONS[idx%8];
        gs.players[pid]={id:pid,nickname:nickname||'PILOT',color:color||'#00FFFF',
          x:sp.x,y:sp.y,angle:0,lives:3,kills:0,wins:0,alive:true};
        room.inputs[pid]={dx:0,dy:0,angle:0,firing:false,seq:0};
      }
      resetNeonBroadcastBaseline(room);
    } else {
      gs.players[socket.id]={id:socket.id,nickname:nickname||'PLAYER',color:color||'#00FFFF',score:0,hasGuessed:false};
    }
    const readyMap={};
    for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
    const teamsForJoiner=room.teams?{red:[...room.teams.red],blue:[...room.teams.blue]}:undefined;
    const stateForJoiner={...gs,currentWord:null,hostId:room.hostId,teams:teamsForJoiner};
    socket.emit('room_joined',{
      code:room.code,gameType:room.gameType,gameState:stateForJoiner,
      hostId:room.hostId,drawHistory:gs.drawHistory||[],
      language:gs.language,category:gs.category,difficulty:gs.difficulty,
      readyMap
    });
    socket.to(room.code).emit('game_state',{...gs,currentWord:null,hostId:room.hostId,teams:teamsForJoiner});
    io.to(room.code).emit('ready_update',{readyMap});
  });

  socket.on('player_ready',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||socket.id===room.hostId) return;
    if(room.readyPlayers.has(socket.id)) room.readyPlayers.delete(socket.id);
    else room.readyPlayers.add(socket.id);
    const gs=room.gameState;
    const readyMap={};
    for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
    io.to(room.code).emit('ready_update',{readyMap});
  });

  socket.on('update_profile',({nickname,color})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room) return;
    const gs=room.gameState;
    const player=gs.players[socket.id];
    if(!player) return;
    if(nickname) player.nickname=String(nickname).trim().slice(0,16).toUpperCase()||player.nickname;
    if(color) player.color=color;
    io.to(room.code).emit('game_state',{...gs,currentWord:null,hostId:room.hostId});
  });

  socket.on('start_game',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||socket.id!==room.hostId) return;
    const gs=room.gameState;
    if(gs.status!=='lobby') return;
    if(['scattergories','quiplash','codenames'].includes(room.gameType)){
      if(room.teams.red.size<1||room.teams.blue.size<1){
        socket.emit('start_error',{message:'Each team needs at least 1 player'});
        return;
      }
      gs.status='starting';
      io.to(room.code).emit('game_countdown');
      setTimeout(()=>{
        if(!rooms.has(room.code)||gs.status!=='starting') return;
        actuallyStartGame(room);
      },3500);
      return;
    }
    const playerIds=Object.keys(gs.players);
    if(playerIds.length>1){
      const nonHost=playerIds.filter(id=>id!==room.hostId);
      // ready check removed — host can start anytime
    }
    gs.status='starting';
    io.to(room.code).emit('game_countdown');
    setTimeout(()=>{
      if(!rooms.has(room.code)||gs.status!=='starting') return;
      actuallyStartGame(room);
    },3500);
  });

  socket.on('new_round',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='neon_blitz') return;
    const gs=room.gameState;
    gs.status='playing';gs.round++;gs.winnerId=undefined;gs.bullets=[];
    let i=0;
    for(const p of Object.values(gs.players)){
      const s=SPAWN_POSITIONS[i++%8];p.x=s.x;p.y=s.y;p.lives=3;p.alive=true;p.angle=0;
    }
    room.lastTick=Date.now();
    resetNeonBroadcastBaseline(room);
    io.to(room.code).emit('game_state',{...gs,hostId:room.hostId});
  });

  socket.on('stop_game',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||socket.id!==room.hostId) return;
    if(room.picTimer){clearInterval(room.picTimer);room.picTimer=null;}
    if(room.wbTimer){clearInterval(room.wbTimer);room.wbTimer=null;}
    if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
    const gs=room.gameState;
    gs.status='game_end';
    if(room.gameType==='pictionary'){
      const finalScores=Object.values(gs.players)
        .sort((a,b)=>(b.score||0)-(a.score||0))
        .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
      io.to(room.code).emit('pic_game_end',{finalScores});
    } else if(room.gameType==='word_bomb'){
      endWordBombGame(room);
    } else if(room.gameType==='trivia'){
      endTriviaGame(room);
    } else if(room.gameType==='snake'){
      const finalScores=Object.values(gs.players)
        .sort((a,b)=>(b.score||0)-(a.score||0))
        .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
      io.to(room.code).emit('snake_game_end',{finalScores});
    } else if(room.gameType==='scattergories'){
      if(gs.scatterTimer){clearTimeout(gs.scatterTimer);gs.scatterTimer=null;}
      const finalScores=Object.values(gs.players).sort((a,b)=>(b.score||0)-(a.score||0));
      const winner=room.teamScores.red>room.teamScores.blue?'red':room.teamScores.red<room.teamScores.blue?'blue':'tie';
      io.to(room.code).emit('scatter_game_end',{finalScores,teamScores:room.teamScores,winner});
    } else if(room.gameType==='quiplash'){
      if(gs.quiplashTimer){clearTimeout(gs.quiplashTimer);gs.quiplashTimer=null;}
      if(gs.voteTimer){clearTimeout(gs.voteTimer);gs.voteTimer=null;}
      endQuiplashGame(room);
    } else if(room.gameType==='codenames'){
      gs.status='game_end';
      const finalScores=Object.values(gs.players).sort((a,b)=>(b.score||0)-(a.score||0));
      const winner=room.teamScores.red>room.teamScores.blue?'red':room.teamScores.red<room.teamScores.blue?'blue':'tie';
      io.to(room.code).emit('codenames_game_end',{winner,reason:'stopped',finalScores,teamScores:room.teamScores,words:gs.words||[],keyCard:gs.keyCard||[],revealed:gs.revealed||[]});
    } else {
      const finalScores=Object.values(gs.players)
        .sort((a,b)=>(b.wins||0)-(a.wins||0)||(b.kills||0)-(a.kills||0))
        .map(p=>({id:p.id,nickname:p.nickname,color:p.color,wins:p.wins||0,kills:p.kills||0}));
      io.to(room.code).emit('game_over',{gameState:{...gs,hostId:room.hostId},finalScores});
    }
  });

  socket.on('reset_game',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room) return;
    if(room.picTimer){clearInterval(room.picTimer);room.picTimer=null;}
    if(room.wbTimer){clearInterval(room.wbTimer);room.wbTimer=null;}
    if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
    room.readyPlayers=new Set([room.hostId]);
    if(room.gameType==='neon_blitz'){
      const gs=room.gameState;
      gs.status='lobby';gs.round=1;gs.winnerId=undefined;gs.bullets=[];
      let i=0;
      for(const p of Object.values(gs.players)){
        const s=SPAWN_POSITIONS[i++%8];p.x=s.x;p.y=s.y;p.kills=0;p.wins=0;p.lives=3;p.alive=true;p.angle=0;
      }
      resetNeonBroadcastBaseline(room);
      io.to(room.code).emit('game_state',{...gs,hostId:room.hostId});
    } else if(room.gameType==='pictionary'){
      const gs=room.gameState;
      gs.status='lobby';gs.round=1;gs.drawerOrder=[];gs.currentDrawerIndex=0;
      gs.currentDrawerId=null;gs.currentWord=null;gs.wordChoices=[];
      gs.timeLeft=PIC_TURN_TIME;gs.drawHistory=[];gs.correctGuessers=[];
      if(room.usedWords) room.usedWords.clear();
      for(const p of Object.values(gs.players)){p.score=0;p.hasGuessed=false;}
      const readyMap={};
      for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
      io.to(room.code).emit('game_state',{...gs,hostId:room.hostId});
      io.to(room.code).emit('ready_update',{readyMap});
    } else if(room.gameType==='word_bomb'){
      const gs=room.gameState;
      gs.status='lobby';gs.currentPlayerIndex=0;gs.currentPlayerId=null;
      gs.playerOrder=[];gs.currentSyllable=null;gs.timeLeft=10;gs.round=1;
      gs.lives={};gs.wbCurrentTurnTime=10;
      const readyMap={};
      for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
      io.to(room.code).emit('game_state',{...gs,hostId:room.hostId});
      io.to(room.code).emit('ready_update',{readyMap});
    } else if(room.gameType==='trivia'){
      const gs=room.gameState;
      gs.status='lobby';gs.questionIndex=0;gs.currentQuestion=null;
      gs.answers={};gs.usedQuestionIndices=[];gs.timeLeft=15;
      for(const p of Object.values(gs.players)) p.score=0;
      const readyMap={};
      for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
      io.to(room.code).emit('game_state',{...gs,hostId:room.hostId});
      io.to(room.code).emit('ready_update',{readyMap});
    } else if(room.gameType==='snake'){
      const gs=room.gameState;
      gs.status='lobby';gs.snakes={};gs.apples=[];gs.tick=0;
      for(const p of Object.values(gs.players)) p.score=0;
      const readyMap={};
      for(const id of Object.keys(gs.players)) readyMap[id]=room.readyPlayers.has(id);
      io.to(room.code).emit('game_state',{...gs,hostId:room.hostId});
      io.to(room.code).emit('ready_update',{readyMap});
    }
  });

  socket.on('input',inp=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='neon_blitz') return;
    const pid=socket.data.playerId;
    const seq=inp.seq;
    if(typeof seq==='number'){
      if(seq<=(room.lastProcessedSeq[pid]||-1)) return; // stale/duplicate, ignore
      room.lastProcessedSeq[pid]=seq;
    }
    room.inputs[pid]=inp;
  });

  // ── Pictionary events ────────────────────────────────────────
  socket.on('pic_draw',cmd=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='pictionary') return;
    const gs=room.gameState;
    if(socket.id!==gs.currentDrawerId||gs.status!=='drawing') return;
    gs.drawHistory.push(cmd);
    if(gs.drawHistory.length>500) gs.drawHistory.shift();
    socket.to(room.code).emit('pic_draw',cmd);
  });

  socket.on('pic_clear',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='pictionary') return;
    if(socket.id!==room.gameState.currentDrawerId) return;
    room.gameState.drawHistory=[];
    io.to(room.code).emit('pic_cleared');
  });

  socket.on('pic_choose_word',({word})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='pictionary') return;
    const gs=room.gameState;
    if(socket.id!==gs.currentDrawerId||gs.status!=='choosing') return;
    gs.currentWord=word;gs.status='drawing';
    gs.timeLeft=PIC_TURN_TIME;
    gs.correctGuessers=[];gs.drawHistory=[];
    room.usedWords.add(word);
    for(const p of Object.values(gs.players)) p.hasGuessed=false;
    io.to(room.code).emit('pic_round_start',{
      drawerId:gs.currentDrawerId,
      drawerNickname:gs.players[gs.currentDrawerId]?.nickname||'',
      wordLength:word.length,timeLeft:gs.timeLeft,
      round:gs.round,totalRounds:gs.totalRounds
    });
    socket.emit('pic_your_word',{word});
    startPicTimer(room);
  });

  socket.on('pic_guess',({text})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='pictionary') return;
    const gs=room.gameState;
    if(gs.status!=='drawing'||socket.id===gs.currentDrawerId) return;
    const player=gs.players[socket.id];
    if(!player||player.hasGuessed) return;
    const guess=(text||'').trim().toLowerCase();
    const correct=guess===(gs.currentWord||'').toLowerCase();
    if(correct){
      player.hasGuessed=true;
      gs.correctGuessers.push(socket.id);
      const points=100+gs.timeLeft;
      player.score=(player.score||0)+points;
      socket.emit('pic_points_earned',{points,word:gs.currentWord,round:gs.round,role:'guesser'});
      io.to(room.code).emit('pic_correct',{playerId:socket.id,nickname:player.nickname,points});
      socket.emit('pic_word_reveal',{word:gs.currentWord});
      const nonDrawers=Object.keys(gs.players).filter(id=>id!==gs.currentDrawerId);
      const allGuessed=nonDrawers.length>0&&nonDrawers.every(id=>gs.players[id]?.hasGuessed);
      if(allGuessed){
        if(room.picTimer){clearInterval(room.picTimer);room.picTimer=null;}
        endPicTurn(room);
      }
    } else {
      io.to(room.code).emit('pic_guess_broadcast',{nickname:player.nickname,text,color:player.color});
    }
  });

  socket.on('pic_next_turn',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='pictionary'||socket.id!==room.hostId) return;
    advancePicTurn(room);
  });

  // ── Word Bomb events ─────────────────────────────────────────
  socket.on('wb_submit_word',({word})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='word_bomb') return;
    const gs=room.gameState;
    if(gs.status!=='playing'||socket.id!==gs.currentPlayerId) return;
    if(!word||typeof word!=='string'){socket.emit('wb_word_result',{playerId:socket.id,word:'',valid:false});return;}
    const w=word.toLowerCase().trim();
    const syllable=(gs.currentSyllable||'').toLowerCase();
    if(w.length<3||!w.includes(syllable)){
      socket.emit('wb_word_result',{playerId:socket.id,word:w,valid:false});
      return;
    }
    if(room.wbTimer){clearInterval(room.wbTimer);room.wbTimer=null;}
    io.to(room.code).emit('wb_word_result',{word:w,playerId:socket.id,nickname:gs.players[socket.id]?.nickname||'',valid:true});
    advanceWordBombTurn(room,false);
  });

  // ── Trivia events ────────────────────────────────────────────
  socket.on('trivia_answer',({answerIndex})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='trivia') return;
    const gs=room.gameState;
    if(gs.status!=='playing'||!gs.currentQuestion) return;
    if(gs.answers[socket.id]!==undefined) return;
    gs.answers[socket.id]=answerIndex;
    socket.emit('trivia_answer_ack',{answerIndex});
    const answeredCount=Object.keys(gs.answers).length;
    const totalPlayers=Object.keys(gs.players).length;
    io.to(room.code).emit('trivia_answer_count',{count:answeredCount,total:totalPlayers});
    if(answeredCount>=totalPlayers){
      if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
      revealTriviaAnswer(room);
    }
  });

  // ── Snake events ─────────────────────────────────────────────
  socket.on('snake_input',({dir})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameType!=='snake') return;
    const gs=room.gameState;
    if(gs.status!=='playing') return;
    const snake=gs.snakes[socket.id];
    if(!snake||!snake.alive) return;
    if(!(snake.dir.x===-dir.x&&snake.dir.y===-dir.y)) snake.pendingDir=dir;
  });

  socket.on('team_join',({team})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||!room.teams) return;
    room.teams.red.delete(socket.id);
    room.teams.blue.delete(socket.id);
    if(team==='red') room.teams.red.add(socket.id);
    else if(team==='blue') room.teams.blue.add(socket.id);
    const gs=room.gameState;
    const teamsData={red:[...room.teams.red],blue:[...room.teams.blue]};
    io.to(room.code).emit('game_state',{...gs,currentWord:null,hostId:room.hostId,teams:teamsData});
  });

  socket.on('scatter_submit',({answers})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameState.status!=='scatter_input') return;
    const gs=room.gameState;
    gs.roundAnswers[socket.id]=answers;
    gs.roundSubmitted.add(socket.id);
    if(gs.roundSubmitted.size>=Object.keys(gs.players).length){
      revealScatterAnswers(room);
    } else {
      io.to(room.code).emit('scatter_submitted_count',{count:gs.roundSubmitted.size,total:Object.keys(gs.players).length});
    }
  });

  socket.on('quiplash_answer',({answer})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameState.status!=='quiplash_submit') return;
    const gs=room.gameState;
    gs.roundAnswers[socket.id]=String(answer).slice(0,120);
    gs.roundSubmitted.add(socket.id);
    socket.emit('quiplash_answer_ack');
    if(gs.roundSubmitted.size>=Object.keys(gs.players).length){
      startQuiplashVoting(room);
    } else {
      io.to(room.code).emit('quiplash_submitted_count',{count:gs.roundSubmitted.size,total:Object.keys(gs.players).length});
    }
  });

  socket.on('quiplash_vote',({answerIdx})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameState.status!=='quiplash_vote') return;
    const gs=room.gameState;
    const myAnswerIdx=gs.shuffledAnswers.findIndex(a=>a.sid===socket.id);
    if(answerIdx===myAnswerIdx) return;
    gs.votes[socket.id]=answerIdx;
    gs.roundVoted.add(socket.id);
    socket.emit('quiplash_vote_ack',{answerIdx});
    if(gs.roundVoted.size>=Object.keys(gs.players).length){
      revealQuiplashResults(room);
    }
  });

  socket.on('codenames_give_clue',({word,number})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameState.status!=='codenames_playing') return;
    const gs=room.gameState;
    if(gs.spymasters[gs.currentTeam]!==socket.id) return;
    gs.clue={word:String(word).trim().toUpperCase(),number:Math.max(1,Math.min(10,parseInt(number)||1))};
    gs.guessesRemaining=gs.clue.number+1;
    io.to(room.code).emit('codenames_clue_given',{team:gs.currentTeam,clue:gs.clue,guessesRemaining:gs.guessesRemaining});
    io.to(room.code).emit('codenames_turn',{team:gs.currentTeam,phase:'guessing',spymaster:gs.spymasters[gs.currentTeam],guessesRemaining:gs.guessesRemaining});
  });

  socket.on('codenames_tap',({wordIdx})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameState.status!=='codenames_playing') return;
    const gs=room.gameState;
    if(gs.revealed[wordIdx]) return;
    const isCurrentTeam=room.teams[gs.currentTeam].has(socket.id);
    const isSpymaster=Object.values(gs.spymasters).includes(socket.id);
    if(!isCurrentTeam||isSpymaster) return;
    if(gs.guessesRemaining<=0) return;
    gs.revealed[wordIdx]=true;
    const color=gs.keyCard[wordIdx];
    let gameOver=false;
    let winner=null;
    if(color==='assassin'){
      gameOver=true;
      winner=gs.currentTeam==='red'?'blue':'red';
    } else {
      if(color==='red') gs.wordsFound.red++;
      else if(color==='blue') gs.wordsFound.blue++;
      if(gs.wordsFound.red>=9){gameOver=true;winner='red';}
      else if(gs.wordsFound.blue>=8){gameOver=true;winner='blue';}
    }
    io.to(room.code).emit('codenames_tap_result',{
      wordIdx,color,word:gs.words[wordIdx],
      revealed:gs.revealed,wordsFound:gs.wordsFound,
      tapper:gs.players[socket.id]?.nickname||'?'
    });
    if(gameOver){
      gs.status='game_end';
      room.teamScores[winner]=(room.teamScores[winner]||0)+1;
      room.teams[winner].forEach(sid=>{if(gs.players[sid]) gs.players[sid].score=(gs.players[sid].score||0)+100;});
      const finalScores=Object.values(gs.players).sort((a,b)=>(b.score||0)-(a.score||0));
      io.to(room.code).emit('codenames_game_end',{
        winner,reason:color==='assassin'?'assassin':'all_found',
        finalScores,teamScores:room.teamScores,
        words:gs.words,keyCard:gs.keyCard,revealed:gs.revealed
      });
      return;
    }
    if(color!==gs.currentTeam){
      switchCodenamesTeam(room);
    } else {
      gs.guessesRemaining--;
      if(gs.guessesRemaining<=0){
        switchCodenamesTeam(room);
      } else {
        io.to(room.code).emit('codenames_turn',{
          team:gs.currentTeam,phase:'guessing',
          guessesRemaining:gs.guessesRemaining,spymaster:gs.spymasters[gs.currentTeam]
        });
      }
    }
  });

  socket.on('codenames_end_turn',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||room.gameState.status!=='codenames_playing') return;
    const gs=room.gameState;
    const isCurrentTeam=room.teams[gs.currentTeam].has(socket.id);
    const isSpymaster=Object.values(gs.spymasters).includes(socket.id);
    if(!isCurrentTeam||isSpymaster) return;
    switchCodenamesTeam(room);
  });

  socket.on('rematch',()=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||socket.id!==room.hostId) return;
    const gs=room.gameState;
    Object.values(gs.players).forEach(p=>{p.score=0;p.hasGuessed=false;});
    if(room.teamScores) room.teamScores={red:0,blue:0};
    gs.status='lobby';
    gs.currentRound=0;
    gs.drawerOrder=[];
    gs.currentDrawerIdx=0;
    gs.currentWord=null;
    gs.drawHistory=[];
    gs.roundAnswers={};
    gs.usedPrompts=new Set();
    gs.words=[];
    gs.keyCard=[];
    gs.revealed=[];
    room.readyPlayers=new Set();
    room.readyPlayers.add(room.hostId);
    const teamsData=room.teams?{red:[...room.teams.red],blue:[...room.teams.blue]}:undefined;
    io.to(room.code).emit('rematch_start',{gameState:{...gs,hostId:room.hostId,teams:teamsData}});
  });

  socket.on('kick_player',({targetId})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room||socket.id!==room.hostId||targetId===room.hostId) return;
    const gs=room.gameState;
    const kickedName=gs.players[targetId]?.nickname||'Player';
    const targetSocket=io.sockets.sockets.get(targetId);
    if(targetSocket){
      targetSocket.emit('you_were_kicked');
      targetSocket.leave(room.code);
      targetSocket.data.roomCode=null;
    }
    delete gs.players[targetId];
    room.readyPlayers.delete(targetId);
    if(room.teams){room.teams.red.delete(targetId);room.teams.blue.delete(targetId);}
    io.to(room.code).emit('player_kicked',{kickedName});
    io.to(room.code).emit('game_state',{...gs,currentWord:null,hostId:room.hostId,
      teams:room.teams?{red:[...room.teams.red],blue:[...room.teams.blue]}:undefined});
  });

  socket.on('react',({emoji})=>{
    const room=rooms.get(socket.data.roomCode);
    if(!room) return;
    const gs=room.gameState;
    const player=gs.players[socket.id];
    if(!player) return;
    const allowed=['❤️','😂','🔥','💀','👏','😮','👍','🎉'];
    if(!allowed.includes(emoji)) return;
    io.to(room.code).emit('player_react',{nickname:player.nickname,color:player.color,emoji});
  });

  socket.on('disconnect',()=>{
    const code=socket.data.roomCode;
    if(!code) return;
    const room=rooms.get(code);
    if(!room) return;
    const gs=room.gameState;

    if(room.gameType==='neon_blitz'&&(gs.status==='playing'||gs.status==='round_end')){
      // Grace period: freeze the player in place instead of removing them,
      // so a reconnect within the window resumes their lives/kills/position
      // instead of appearing as a new player. Deferred cleanup happens in
      // removeNeonPlayer() when the timer fires (or is cancelled early by a
      // reconnect in join_room above). Everything below this block is the
      // generic multi-game disconnect path, shared by the other 7 games —
      // this early return keeps neon_blitz's grace period fully isolated
      // from it.
      const pid=socket.data.playerId;
      const player=gs.players[pid];
      if(player) room.inputs[pid]={dx:0,dy:0,angle:player.angle,firing:false,seq:room.lastProcessedSeq[pid]||0};
      room.pendingRemovals[pid]=setTimeout(()=>{
        delete room.pendingRemovals[pid];
        removeNeonPlayer(room,code,pid);
      },NB_RECONNECT_GRACE_MS);
      return;
    }

    const leftId=room.gameType==='neon_blitz'?(socket.data.playerId||socket.id):socket.id;
    const leftNick=gs.players[leftId]?.nickname||'A player';
    const wasDrawer=gs.currentDrawerId===leftId;
    room.readyPlayers.delete(leftId);
    if(room.teams){
      room.teams.red.delete(leftId);
      room.teams.blue.delete(leftId);
    }
    delete gs.players[leftId];
    io.to(room.code).emit('player_left',{name:leftNick});
    if(room.gameType==='neon_blitz'){
      delete room.inputs[leftId];delete room.cooldowns[leftId];
    }
    if(Object.keys(gs.players).length===0){deleteRoom(code);return;}
    if(room.hostId===leftId){
      const remaining=Object.keys(gs.players);
      if(remaining.length>0){
        const newHostId=remaining[0];
        room.hostId=newHostId;
        gs.hostId=newHostId;
        room.readyPlayers.add(newHostId);
        io.to(room.code).emit('host_transferred',{newHostId,newHostName:gs.players[newHostId]?.nickname||'Player'});
      }
    }

    if(room.gameType==='pictionary'&&gs.status!=='lobby'&&gs.status!=='game_end'){
      const orderIdx=gs.drawerOrder.indexOf(leftId);
      if(orderIdx!==-1){
        gs.drawerOrder.splice(orderIdx,1);
        if(orderIdx<gs.currentDrawerIndex) gs.currentDrawerIndex=Math.max(0,gs.currentDrawerIndex-1);
        else if(gs.currentDrawerIndex>=gs.drawerOrder.length) gs.currentDrawerIndex=0;
      }
      io.to(code).emit('pic_player_left_notify',{nickname:leftNick});
      if(wasDrawer){
        if(room.picTimer){clearInterval(room.picTimer);room.picTimer=null;}
        if(gs.status==='drawing') endPicTurn(room);
        else if(gs.status==='choosing'){
          if(gs.drawerOrder.length===0){deleteRoom(code);return;}
          advancePicTurn(room);
        }
      } else {
        io.to(code).emit('game_state',{...gs,currentWord:null,hostId:room.hostId});
      }
    } else if(room.gameType==='word_bomb'&&gs.status==='playing'){
      const orderIdx=gs.playerOrder.indexOf(leftId);
      if(orderIdx!==-1) gs.playerOrder.splice(orderIdx,1);
      delete gs.lives[leftId];
      const alivePlayers=gs.playerOrder.filter(id=>gs.players[id]&&(gs.lives[id]||0)>0);
      if(alivePlayers.length<=1){endWordBombGame(room);return;}
      if(gs.currentPlayerId===leftId){
        if(room.wbTimer){clearInterval(room.wbTimer);room.wbTimer=null;}
        if(gs.playerOrder.length>0){
          gs.currentPlayerIndex=Math.max(0,(orderIdx||0)-1);
          advanceWordBombTurn(room,true);
        }
      } else {
        io.to(code).emit('game_state',{...gs,hostId:room.hostId});
      }
    } else if(room.gameType==='trivia'&&gs.status==='playing'){
      const totalPlayers=Object.keys(gs.players).length;
      if(totalPlayers<=1){endTriviaGame(room);return;}
      if(gs.answers&&Object.keys(gs.answers).length>=totalPlayers){
        if(room.triviaTimer){clearInterval(room.triviaTimer);room.triviaTimer=null;}
        revealTriviaAnswer(room);
      }
      io.to(code).emit('game_state',{...gs,hostId:room.hostId});
    } else if(room.gameType==='snake'&&gs.status==='playing'){
      if(gs.snakes[leftId]) gs.snakes[leftId].alive=false;
      io.to(code).emit('snake_died',{playerId:leftId});
      const stillAlive=Object.keys(gs.snakes).filter(id=>gs.snakes[id].alive);
      if(stillAlive.length<=1&&Object.keys(gs.snakes).length>1){
        gs.status='game_end';
        const finalScores=Object.values(gs.players)
          .sort((a,b)=>(b.score||0)-(a.score||0))
          .map(p=>({id:p.id,nickname:p.nickname,color:p.color,score:p.score||0}));
        io.to(code).emit('snake_game_end',{finalScores});
      }
    } else {
      io.to(code).emit('game_state',{...gs,hostId:room.hostId});
    }
    // Update ready map
    const readyMap={};
    if(rooms.has(code)){
      const r=rooms.get(code);
      for(const id of Object.keys(r.gameState.players)) readyMap[id]=r.readyPlayers.has(id);
      io.to(code).emit('ready_update',{readyMap});
    }
  });
});

httpServer.listen(PORT,'0.0.0.0',()=>{
  const ifaces=require('os').networkInterfaces();
  let localIp='localhost';
  for(const iface of Object.values(ifaces))
    for(const a of iface) if(a.family==='IPv4'&&!a.internal){localIp=a.address;break;}
  console.log(`\n🎮 ARCADE 101 server running`);
  console.log(`   Local:   http://${localIp}:${PORT}`);
  console.log(`   Web UI + Socket.IO on same port\n`);
});
