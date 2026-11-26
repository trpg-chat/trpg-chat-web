export const dndChapters = [
  {
    id: 'quick-start',
    title: '第一次跑团',
    content: <>
      <p>《龙与地下城》（Dungeons &amp; Dragons，D&amp;D）是以奇幻冒险为主的桌面角色扮演游戏。玩家各自扮演一名冒险者。地下城主（Dungeon Master，DM）描述环境、扮演非玩家角色（NPC）和怪物，并在结果有变数时裁定规则。</p>
      <ol>
        <li>团前确认规则年份、起始等级、可用资料、是否有自订规则，以及这次是单次冒险还是长期战役。</li>
        <li>选一张预制角色卡，或按下一节的步骤建卡。首场先认得自己的生命值、护甲等级、常用检定和一两项擅长的行动。</li>
        <li>DM 描述情境，玩家说想做什么以及打算怎么做。需要掷骰时，DM 指定检定和所用加值，然后根据结果叙述后续。</li>
      </ol>
      <p>本手册使用第五版 2024 修订规则（D&amp;D Beyond 也标为 5.5e）。旧团或角色卡写着 5e 时，先问 DM 使用 2014 还是 2024 规则。<a href="https://www.dndbeyond.com/sources/dnd/br-2024">官方新版基础规则</a></p>
    </>,
  },
  {
    id: 'character',
    title: '建卡、职业与起源',
    content: <>
      <ol>
        <li><strong>选职业和概念。</strong>职业决定生命骰、擅长的豁免、装备训练、核心特性及施法方式。先用一句话写下角色为什么愿意跟队冒险。</li>
        <li><strong>选背景和种族。</strong>新版背景通常给出职业之外的技能和工具熟练、起源专长、初始装备选项及三个可调整属性。对这三个属性任选两个分别加 2 和 1，或三个各加 1。种族提供体型、速度与种族特性。按建卡规则填写语言。</li>
        <li><strong>分配属性。</strong>按本团约定选标准数组（15、14、13、12、10、8）、27 点购，或每项投四个 d6 取最高三个相加、共投六组。分配给力量 STR、敏捷 DEX、体质 CON、智力 INT、感知 WIS、魅力 CHA，再应用背景调整。调整值等于（属性值 − 10）÷ 2 向下取整，例如 16 为 +3，9 为 −1。</li>
        <li><strong>填衍生数值。</strong>记录熟练加值、技能及豁免、先攻、被动察觉、速度和护甲等级（AC）。1 级生命值通常为职业生命骰最大值加体质调整值，例如 d10 和 CON +2 得 12 HP。无甲的基础 AC 为 10 + 敏捷调整值，有护甲或特性时按该条计算，多个基础 AC 公式择一。</li>
        <li><strong>填可消耗资源。</strong>选武器、护甲、冒险装备及工具，记下命中加值与伤害。施法者另记戏法、已准备法术、法术位、法术攻击加值和豁免 DC。角色卡还应留出临时 HP、专注、状态和休息后恢复的资源栏。</li>
      </ol>
      <h3>核心职业速览</h3>
      <ul>
        <li><strong>近战与机动。</strong>野蛮人（Barbarian）靠狂暴作战，战士（Fighter）专注武器与战斗技巧，武僧（Monk）结合徒手攻击和机动，游荡者（Rogue）靠专精、偷袭和灵活的附赠动作发挥。</li>
        <li><strong>武技与施法。</strong>圣武士（Paladin）以誓言、近战和支援法术见长，游侠（Ranger）结合武器、追踪和自然魔法。</li>
        <li><strong>施法职业。</strong>吟游诗人（Bard）擅长鼓舞、技能和魔法，牧师（Cleric）使用神术，德鲁伊（Druid）使用自然魔法和荒野形态，术士（Sorcerer）能以超魔调整施法，契术师（Warlock）使用契约魔法和祈唤，法师（Wizard）依靠法术书扩充法术选择。</li>
      </ul>
      <p>新版核心职业在 3 级获得子职。起源、通用、战斗风格和传奇恩惠专长有各自的获取途径和先决条件。查看职业等级表及具体选项填写角色卡。<a href="https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character">建卡与升级</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/character-classes">职业</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/character-origins">角色起源</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/feats">专长</a></p>
    </>,
  },
  {
    id: 'checks',
    title: '检定、豁免与优势',
    content: <>
      <p>D20 检定有三类。通常用 <code>1d20 + 属性调整值 + 适用的熟练加值 + 其他修正</code>。总值达到目标值即成功。玩家熟练加值按角色总等级增长，1–4 级 +2、5–8 级 +3、9–12 级 +4、13–16 级 +5、17–20 级 +6。同一掷骰通常只加一次熟练，专精（Expertise）按特性把相应技能的熟练加值翻倍。</p>
      <dl>
        <dt><strong>属性检定（Ability Check）</strong></dt><dd>用来尝试某件事，如攀爬、潜行、调查或交涉，由 DM 选属性和适用技能或工具，并设难度等级（DC）。常见的简单、中等、困难 DC 分别是 10、15、20。属性与技能可以因做法改变，例如以显露蛮力威吓时由 DM 决定能否用力量（威吓）。</dd>
        <dt><strong>豁免（Saving Throw）</strong></dt><dd>用来抵抗威胁，如躲开爆炸或承受毒素。效果指定用哪项属性、DC 和成败后果。熟练按豁免项判断。</dd>
        <dt><strong>攻击检定（Attack Roll）</strong></dt><dd>投 d20 判断能否击中目标的 AC，命中后再掷伤害。自然 20 直接命中且重击，自然 1 直接失手。一般属性检定和普通豁免没有这种自动成败规则。</dd>
      </dl>
      <p><strong>优势与劣势。</strong>各掷两个 d20，优势取高，劣势取低，再加修正。同种情况不叠加。两者并存时只掷一个 d20。英雄激励（Heroic Inspiration）允许刚掷完时重掷其中一颗骰并接受新结果。每个角色同时最多持有一份。</p>
      <h3>技能与常用属性</h3>
      <ul>
        <li><strong>力量。</strong>运动（Athletics）。</li>
        <li><strong>敏捷。</strong>体操（Acrobatics）、巧手（Sleight of Hand）、隐匿（Stealth）。</li>
        <li><strong>智力。</strong>奥秘（Arcana）、历史（History）、调查（Investigation）、自然（Nature）、宗教（Religion）。</li>
        <li><strong>感知。</strong>驯兽（Animal Handling）、洞悉（Insight）、医药（Medicine）、察觉（Perception）、生存（Survival）。</li>
        <li><strong>魅力。</strong>欺瞒（Deception）、威吓（Intimidation）、表演（Performance）、说服（Persuasion）。</li>
      </ul>
      <p>体质也可以做属性检定，例如在艰难行军中考验耐力。它没有默认对应的技能。</p>
      <p><strong>不用每次都掷。</strong>没压力时能稳妥完成的事可直接叙述，明显不可行的事可以说明原因。被动察觉通常为 10 + 感知（察觉）加值，有优势加 5、有劣势减 5。团队检定、协助和工具与技能并用时，按具体规则和 DM 裁定。<a href="https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game">游戏流程与 D20 检定</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary">规则术语表</a></p>
    </>,
  },
  {
    id: 'exploration',
    title: '探索、旅行与交涉',
    content: <>
      <h3>探索</h3>
      <p>先说明走位、队伍顺序、照明、打算检查的对象及用到的工具。看见刻痕可能用感知（察觉），推断线索如何关联可能用智力（调查）。搜索动作（Search）处理找线索或感知端倪，研究动作（Study）处理回忆及解读知识。掩蔽、光线和感官不同于遮挡攻击的掩护，隐匿时查术语表的躲藏（Hide）和隐形（Invisible）。</p>
      <p>需要细算时，用快速、普通或慢速旅行规则和地形限制；同时记录补给、时间、导航和宿营安排。处理坠落、窒息、饥渴、天气或陷阱时，先查触发方式、豁免、伤害与后续状态。队伍有绳索、照明、坐骑、工具或法术时，可以把它们写进实际做法。</p>
      <h3>交涉</h3>
      <p>先说你希望 NPC 做什么、愿意拿出什么条件，并留意对方的目标和敌友态度。影响动作（Influence）用来处理结果未定的请求，可能涉及说服、欺瞒、威吓、表演或驯兽。察言观色可以提供额外信息。DM 根据请求是否合理、对方是否愿意以及骰点决定反应。</p>
      <p><a href="https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game">社交、探索与旅行</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/dms-toolbox">陷阱和环境规则</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary">动作与感官词条</a></p>
    </>,
  },
  {
    id: 'combat',
    title: '先攻、回合与攻击',
    content: <>
      <ol>
        <li><strong>排先攻。</strong>DM 确定站位，参与者掷敏捷检定决定顺序，从高到低行动。2024 规则下，遭突袭者通常以劣势掷先攻。一轮约六秒，每个参与者在一轮中通常有一个回合。</li>
        <li><strong>分配移动与行动。</strong>你可以将移动拆到动作前后，总距离受速度限制。通常可用一个动作。只有特性、法术或规则授予附赠动作（Bonus Action）时才能使用，每回合至多一个。反应（Reaction）有触发条件，用过后到你下回合开始时恢复。</li>
        <li><strong>选目标并结算。</strong>确认距离、掩护、状态和优劣势，掷命中，再掷伤害。近战武器通常用力量，远程武器通常用敏捷，灵巧武器可在两项中择一，并用同一属性结算命中和伤害。你熟练的武器在攻击检定上加熟练值。</li>
      </ol>
      <h3>常见动作和移动</h3>
      <ul>
        <li><strong>攻击（Attack）与魔法（Magic）。</strong>攻击动作一般做一次攻击，有额外攻击特性时查可做几次。魔法动作处理施法时间为一个动作的法术和要求此动作的魔法效果。武器精通必须有对应特性并选定相应武器。</li>
        <li><strong>疾走（Dash）、撤离（Disengage）、闪避（Dodge）。</strong>疾走额外获得相当于速度的移动额度。撤离使你本回合余下的移动不引发借机攻击。闪避通常令你看得见的攻击者以劣势攻击你，并使你进行敏捷豁免时获得优势。</li>
        <li><strong>协助（Help）、准备（Ready）、使用（Utilize）。</strong>协助按用途给予队友优势或用于稳定伤者等。准备先说可感知的触发条件和行动，之后消耗反应执行。准备法术时会先施法并消耗相应资源，等待期间需要专注。需要整个动作操作物品时使用 Utilize。</li>
        <li><strong>地形与触及。</strong>困难地形每移动 1 尺通常多花 1 尺移动额度。离开能看见你的敌人的触及时，可能触发它的借机攻击。传送和未使用你自身移动、动作、附赠动作或反应的强制位移通常不触发。</li>
      </ul>
      <p>半身掩护通常给 AC 和敏捷豁免 +2，四分之三掩护给 +5，完全掩护会阻挡直接选定目标。远程攻击若有能看见你且未失能的敌人在 5 尺内，通常有劣势。新版徒手打击可选伤害、擒抱或推撞。擒抱和推撞通常由目标选力量或敏捷豁免，DC 为 8 + 发起者的力量调整值 + 熟练加值。<a href="https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game">战斗规则</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary">动作、徒手打击与借机攻击</a></p>
    </>,
  },
  {
    id: 'damage',
    title: '伤害、状态、休息与倒地',
    content: <>
      <ul>
        <li><strong>伤害和重击。</strong>命中一般按武器或法术说明掷伤害，一般武器攻击加相应属性调整值。重击将这次攻击的伤害骰多掷一份，固定修正只加一次。例如常规 <code>1d8+3</code> 可变为 <code>2d8+3</code>。伤害抗性对相应类型减半（向下取整），易伤加倍，免疫免除该类型伤害。</li>
        <li><strong>生命值和状态。</strong>临时 HP 先承受伤害、不可相加，也不能让 0 HP 的角色恢复意识。HP 不超过一半时进入浴血（Bloodied），可触发其他效果。俯卧、束缚、失能、麻痹、昏迷等状态可能影响移动、动作和骰点。新版力竭每级令 D20 检定 −2、速度 −5 尺，到 6 级死亡。</li>
        <li><strong>倒地和死亡豁免。</strong>玩家角色到 0 HP 通常昏迷。如果伤害降到 0 后的溢出部分达到最大 HP，立即死亡。尚未稳定的角色以 0 HP 开始回合时掷 d20，10 或以上记成功，三次成功稳定、三次失败死亡。自然 1 记两次失败，自然 20 恢复 1 HP。0 HP 时受伤通常记一次失败，重击记两次。队友可通过治疗恢复 HP，或用协助动作做 DC 10 的感知（医药）检定稳定。</li>
        <li><strong>休息。</strong>短休一般一小时，可以花生命骰并加体质调整值恢复 HP。长休一般至少八小时，完成后恢复损失的 HP 和已花费的生命骰、减少一级力竭。两种休息都可能恢复职业资源，按具体条目处理。记清休息中断和再次长休的时间限制。</li>
      </ul>
      <h3>状态速查</h3>
      <ul>
        <li><strong>感官。</strong>目盲无法视物，自己的攻击有劣势、对自己的攻击有优势。耳聋会自动失败依赖听觉的检定。隐形会影响先攻、攻击和选定目标，能看见隐形生物的敌人可能免受其中一些影响。</li>
        <li><strong>行动受限。</strong>擒抱和束缚使速度归零，束缚还影响攻击和敏捷豁免。俯卧通常要花相当于一半速度的移动额度起身。失能会失去动作、附赠动作和反应，并结束专注。</li>
        <li><strong>进一步控制。</strong>震慑会导致失能并自动失败力量、敏捷豁免。麻痹和昏迷还可能让近身攻击命中时直接重击。石化把目标变为固体并产生额外抗性和能力限制。</li>
        <li><strong>其他状态。</strong>魅惑限制对施加者的攻击，恐慌会因恐惧源影响检定和移动，中毒会令攻击和属性检定有劣势。除力竭等规则说明的例外，同种状态效果通常不叠加。</li>
      </ul>
      <p>记状态时同时写明持续多久、谁的回合结束时处理、是否可以再次豁免。<a href="https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game">伤害与治疗</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary">状态和休息完整版</a></p>
    </>,
  },
  {
    id: 'spellcasting',
    title: '施法、法术位与专注',
    content: <>
      <ol>
        <li><strong>先查角色能施放什么。</strong>职业与特性决定可准备法术、施法属性和可用法术位。戏法不消耗位。通常用不低于法术环阶的法术位施放该法术，高环效果以法术说明为准。2024 规则每个回合最多消耗一个法术位施法。</li>
        <li><strong>看施法条目。</strong>核对施法时间、射程、目标、作用范围、持续时间和成分。V 是语言，S 是姿势，M 是材料。能否用材料袋或法器代替，要看职业能力和材料是否有价格或会消耗。确认目标与施法者之间没有完全掩护。</li>
        <li><strong>区分攻击和豁免。</strong>法术攻击通常由施法者用 <code>1d20 + 熟练加值 + 施法属性调整值</code> 对抗 AC。要求豁免时一般由目标掷骰，DC 为 <code>8 + 熟练加值 + 施法属性调整值</code>。法术如何伤害、半伤或施加状态看具体描述。</li>
        <li><strong>追踪专注和仪式。</strong>一次只能维持一个专注。受到伤害通常做体质豁免，DC 为 10 或伤害的一半（向下取整）中较大者，上限 30。失能、死亡或开始另一项需要专注的效果会结束原专注。带仪式标签且符合角色施法条件的法术，通常可多花十分钟而免耗法术位。</li>
      </ol>
      <p>查看职业表区分普通施法与契约魔法。兼职时先按各职业处理法术准备，再按兼职规则计算普通法术位，契约法术位另记。<a href="https://www.dndbeyond.com/sources/dnd/br-2024/spells">施法规则</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/spell-descriptions">公开法术条目</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character">兼职规则</a></p>
    </>,
  },
  {
    id: 'equipment',
    title: '装备、奖励与升级',
    content: <>
      <ul>
        <li><strong>武器与护甲。</strong>武器分类有简易和军用，核对伤害类型、射程、装填、轻型、双手、触及等属性。新版武器精通效果另查。护甲分轻甲、中甲、重甲，分别核对 AC、可加的敏捷值、是否影响隐匿及力量条件。盾牌通常增加 2 AC。</li>
        <li><strong>补给和工具。</strong>记下货币、弹药、消耗品、工具和负重。购买服务、制作物品或乘车乘船时查相应装备或主持规则。工具熟练反映角色能用该工具完成什么，也可能影响相关检定。</li>
        <li><strong>魔法物品。</strong>拿到物品后查使用次数、恢复时间、是否同调以及职业等限制。通常同时同调最多三件。药剂、卷轴、魔杖等消耗和使用动作按描述处理。</li>
        <li><strong>升级。</strong>按 DM 约定用经验值或故事进度。每次升级更新生命值和生命骰、职业特性、熟练加值、专长和施法资源，核对因熟练变化而受影响的检定、攻击和 DC。兼职前查当前职业与新职业的属性门槛、训练和各自的等级表。</li>
      </ul>
      <p><a href="https://www.dndbeyond.com/sources/dnd/br-2024/equipment">装备、物价与制作</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/magic-items">魔法物品与奖励</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character">等级成长</a></p>
    </>,
  },
  {
    id: 'dungeon-master',
    title: 'DM 的备团与现场裁定',
    content: <>
      <ol>
        <li><strong>开团前约定玩法。</strong>让玩家知道设定、起始等级、角色彼此如何认识、素材来源、内容边界、掷骰公开范围和升级方式。给每个角色一个能参与冒险的理由。</li>
        <li><strong>准备场景及其变化。</strong>写下地点、NPC 的目标、可发现的信息、玩家耽搁或失败时会发生什么。比如渡口受阻时，可修船、和守卫谈判、沿河找浅滩，或正面对抗。给关键线索留出不同获取方式。</li>
        <li><strong>配置遭遇。</strong>2024 的战斗遭遇用队伍等级、人数和目标难度确定 XP 预算，再累加怪物 XP。怪物挑战等级（CR）和预算用于估计，仍要看双方行动次数、范围能力、地形、队伍资源与逃跑路线。场景目标也可设为营救、拖延或夺回物品。</li>
        <li><strong>看懂怪物数据。</strong>开战前标注 AC、HP、速度和感官，再核对攻击、豁免 DC、伤害抗性、回充和可用反应。有传奇动作、传奇抗性和巢穴规则时按该数据块处理。回合中记录已用资源并及时结算持续效果。</li>
        <li><strong>处理现场疑问。</strong>先查实际特性、法术或效果的文本，再用通用规则补足。需要先推进剧情时，可以说明临时裁定，并在团后统一核对。结算时记录奖励、NPC 的后续反应和下一次开团起点。</li>
      </ol>
      <p><a href="https://www.dndbeyond.com/sources/dnd/br-2024/the-basics">官方 DM 入门</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/dms-toolbox">遭遇、陷阱与环境工具</a> · <a href="https://www.dndbeyond.com/sources/dnd/br-2024/how-to-use-a-monster">怪物数据块指南</a></p>
    </>,
  },
  {
    id: 'chat-dice',
    title: '在 TRPG Chat 实际掷骰',
    content: <>
      <p>先写角色意图，等 DM 确认检定后掷骰。支持规则掷骰的服务器可点骰子按钮选择 D&amp;D，设置检定类型、目标、调整值与优劣势，自动计算结果。可以在主聊天置顶顺序、状态和回合记录，在侧聊商量规则。</p>
      <ul>
        <li><strong>技能检定。</strong>角色敏捷 +3、隐匿熟练 +2，发送 <code>/roll dnd check 15 5</code>，以 +5 调整值检定 DC 15。不填写目标时，在目标位置使用 <code>-</code>。</li>
        <li><strong>优势和劣势。</strong>发送 <code>/roll dnd check 15 5 adv</code>，自动取两个 d20 中较高者再加 5。劣势使用 <code>dis</code>。</li>
        <li><strong>命中与伤害。</strong>先发 <code>/roll dnd attack 15 5</code> 与 AC 15 比较。命中后发 <code>/roll dnd damage 1d8+3</code>。重击使用 <code>/roll dnd damage 1d8+3 critical</code>，会自动加倍伤害骰，固定加值保持不变。</li>
        <li><strong>先攻和死亡豁免。</strong>敏捷 +2 的角色发 <code>/roll dnd initiative - 2</code> 掷先攻。死亡豁免发 <code>/roll dnd death - 0</code>，由玩家分别记下成功与失败次数。</li>
      </ul>
      <p>旧版服务器可继续发送 <code>/roll d20+5</code>、<code>/roll 2d20</code> 等普通骰式，再由玩家比较目标或取用优势、劣势结果。</p>
      <p><a href="/help/#chat">聊天与掷骰说明</a></p>
    </>,
  },
  {
    id: 'editions',
    title: '2014 与 2024 规则对照',
    content: <>
      <ul>
        <li><strong>角色来源。</strong>2014 核心规则的属性加值通常来自种族，专长为可选规则。2024 的属性加值随背景，起源专长是背景建卡的一环，部分职业获得武器精通。用获准的旧背景或种族时，按新版建卡兼容条款调整。</li>
        <li><strong>突袭与擒抱。</strong>2014 遭突袭的角色首回合不能移动或行动，首回合结束前也不能用反应。2024 突袭通常给先攻劣势。2014 通常用运动与运动或体操做擒抱对抗。2024 的初次擒抱由目标做力量或敏捷豁免。</li>
        <li><strong>施法。</strong>2014 用附赠动作施法时，该回合其他法术限施法时间为一个动作的戏法。2024 改以每回合至多消耗一个法术位为通则，还要各自满足动作、反应和特性限制。</li>
        <li><strong>力竭、激励和长休。</strong>2014 力竭使用逐级效果表，灵感通常给一次检定优势，长休恢复用掉的生命骰最多为总数的一半（至少一个）。2024 用逐级固定扣值，英雄激励可重掷一颗骰，长休恢复全部已用生命骰。</li>
        <li><strong>遭遇与已有角色。</strong>2014 遭遇算法有怪物数量倍数与不同的难度分级，2024 用低、中、高的 XP 预算。继续旧卡或迁移整团时，共同确认每个角色使用的职业、子职、法术和专长文本，尤其是已有新版重印的条目。</li>
      </ul>
      <p><a href="https://www.dndbeyond.com/sources/dnd/basic-rules-2014">2014 官方基础规则</a> · <a href="https://www.dndbeyond.com/posts/1810-updates-in-the-players-handbook-2024">官方版本变更与旧资料兼容说明</a></p>
    </>,
  },
  {
    id: 'references',
    title: '规则原文与角色卡',
    content: <>
      <ul>
        <li>查完整桌面流程、职业细表、物品、术语以及公开怪物数据。<a href="https://www.dndbeyond.com/sources/dnd/br-2024">D&amp;D Beyond Basic Rules</a></li>
        <li>下载纸面角色卡或建立线上角色。<a href="https://www.dndbeyond.com/resources/1779-d-d-character-sheets">D&amp;D 角色卡</a></li>
        <li>查完整核心书中各自负责的内容，包括玩家选项、主持工具与怪物。<a href="https://www.dndbeyond.com/sources/dnd/phb-2024">玩家手册（2024）</a> · <a href="https://www.dndbeyond.com/sources/dnd/dmg-2024">地下城主指南（2024）</a> · <a href="https://www.dndbeyond.com/sources/dnd/mm-2024">怪物图鉴（2025 年发行）</a></li>
      </ul>
      <p>本文以中文重新归纳规则，并提供自编的跑团及掷骰示例。规则参考 Wizards of the Coast LLC 的 <a href="https://www.dndbeyond.com/srd">System Reference Document 5.2.1</a>，该文档采用 <a href="https://creativecommons.org/licenses/by/4.0/legalcode">CC BY 4.0 许可证</a>。</p>
    </>,
  },
]
