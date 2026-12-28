export const guideIndex={"path":"/guides","title":"视频处理指南｜AI 创作、下载、转换与压缩 - 轻影","description":"轻影网页版与 Mac 使用指南，涵盖视频翻译、智能切片、音色复刻、下载、转文字、转换和压缩。"}
export const guides=[
 {path:'/guides/save-video-on-phone',title:'手机如何保存视频到相册？iPhone 与安卓操作指南 - 轻影',description:'用轻影解析视频链接，在手机浏览器准备视频，再通过系统分享菜单保存。了解 iPhone、安卓的相册与文件下载区别，以及找不到保存选项时怎么办。',heading:'手机保存视频：相册和下载文件有什么不同？',summary:'从分享链接开始，完成视频准备，再选择手机提供的保存方式。',tool:'/video-downloader',action:'打开视频下载',updatedAt:'2026-11-30',sections:[
 {heading:'先解析，再准备视频',paragraphs:['复制公开作品的分享链接，或整段分享文案，粘贴到轻影的视频下载工具中，点击“解析链接”。找到作品后，点击“准备视频并保存”。','视频需要先下载到浏览器的临时空间。较长的视频或较慢的网络会增加等待时间；准备完成后，再点击保存按钮。这个步骤不是已经存入相册。']},
 {heading:'iPhone：在系统分享菜单中保存',paragraphs:['在支持文件分享的浏览器中，准备好视频后点击保存，会打开系统分享菜单。如果出现“存储视频”，选择它后可到“照片”中查看。系统询问照片权限时，需要允许保存。','如果菜单里只有“存储到文件”，这次保存的位置就是“文件”App，不是照片相册。可以从文件中打开视频，再查看分享菜单是否提供“存储视频”。菜单选项取决于浏览器、系统和视频格式。']},
 {heading:'安卓：查看分享菜单或下载目录',paragraphs:['安卓手机的浏览器和相册应用差异较大。准备好视频后，使用系统提供的保存或分享选项；如果浏览器走的是文件下载，先到“下载”或文件管理应用中查找。','下载到文件不代表相册会立刻显示。可以用本机相册或文件管理器打开视频，确认是否支持导入、移动或保存到相册。轻影网页无法静默写入手机相册。']},
 {heading:'没有保存选项，或者视频打不开',paragraphs:['可以先用系统浏览器重新打开轻影，避免内置浏览器功能受限。确认下载已经完成，并检查手机剩余空间。取消分享不会自动完成保存，可以回到轻影重新点击。','某些视频编码无法被手机相册识别。可在电脑上使用轻影转换为 MP4，再传到手机；MP4 是容器格式，实际兼容性也取决于视频和音频编码。请只保存你拥有或获授权的作品。']}
 ],related:['/guides/video-to-text','/guides/compress-video','/guides/mov-to-mp4']},
 {path:'/guides/video-to-text',title:'视频怎么提取文字？链接与本地视频转文案教程 - 轻影',description:'通过视频链接或本地文件提取口播文字，了解语言选择、TXT 与 SRT 导出，以及识别慢、没有语音和文字不准确时的处理方法。',heading:'视频怎么提取文字？从链接或本地文件开始。',summary:'提取视频里说出的内容，复制成文案，或导出带时间的字幕。',tool:'/video-to-text',action:'开始提取文案',updatedAt:'2026-12-27',sections:[
 {heading:'视频链接：不用先手动下载',paragraphs:['复制视频分享链接或完整分享文案，打开轻影的视频提取文案页面，粘贴后选择视频中实际说话的语言，点击“提取文案”。','轻影优先读取原语言字幕，没有可用字幕时再识别语音。网页识别会将音频发送至轻影和 DeepSeek。']},
 {heading:'本地视频：从文件开始',paragraphs:['已有视频文件时，点击工具中的“本地视频提取／最近文案”，选择文件后开始识别。无需先上传到某个视频平台，也不必为文件生成分享链接。','网页语音识别限 60 秒、200 MB。长视频可用 Mac 版在本机识别，语音模型首次使用时下载。']},
 {heading:'复制文案，还是导出字幕？',paragraphs:['整篇文案可复制或导出 TXT。有时间戳时，可导出独立的 SRT 字幕文件。','识别结果可以编辑。发布之前建议对照原视频检查人名、数字、英文缩写和专业词语，背景音乐、多人同时说话或含糊的发音都可能影响准确度。']},
 {heading:'识别慢或失败时，先判断停在哪一步',paragraphs:['“读取视频”主要受平台访问和网络影响；“准备模型”通常发生在首次使用；“识别语音”则与视频长度和设备性能有关。桌面版适合持续处理较长视频。','如果链接无法解析，确认作品公开可访问，或使用你已有且获授权的本地文件。若识别文字不对，先检查语音语言选择；提取文案的语言选择用于识别原话，不是把中文翻译成英文。']}
 ],related:['/guides/video-translation','/guides/ai-video-clips','/guides/remove-video-subtitles']},
 {path:'/guides/compress-video',title:'视频太大怎么压缩？画质、分辨率与格式选择指南 - 轻影',description:'视频压缩怎么选画质和分辨率？用轻影生成更小的视频副本，了解为什么压缩后体积可能变大、转换 MP4 与压缩的区别，以及如何保留原文件。',heading:'视频太大怎么压缩，同时尽量保留画质？',summary:'先用默认设置试一段，再根据分享用途调整画质和分辨率。',tool:'/video-compressor',action:'打开视频压缩',updatedAt:'2026-11-30',sections:[
 {heading:'从默认设置开始',paragraphs:['打开轻影的视频压缩工具，选择本地视频，先保留原分辨率，使用默认压缩设置生成副本。完成后比较文件大小，并观看文字、人物和运动画面。','原文件会保留，可以尝试不同设置后选择合适的一份。压缩不会保证固定缩小百分比，原视频的编码、码率、长度和画面内容都会影响结果。']},
 {heading:'画质和分辨率怎么选？',paragraphs:['画质设置决定压缩的取舍。更强的压缩通常体积更小，但细节也更容易丢失。画面中有小字、产品细节或快速运动时，先使用较温和的设置。','只需在手机上观看和分享时，可以尝试降低分辨率；需要后续剪辑或保留细节时，优先保留原分辨率。反复压缩同一份成品会继续损失细节，建议每次都从原文件开始。']},
 {heading:'为什么压缩后可能没有变小？',paragraphs:['原视频可能已经压得很小，或采用了压缩效率较高的编码。重新编码成另一种格式，即使画质没有提升，体积也可能增加。','这时不要只看设置名称，应该比较实际结果。可以尝试更强的压缩或更低的分辨率；如果画质损失已经明显，保留原文件可能更合适。轻影不会把“压缩”解释成无损恢复细节。']},
 {heading:'转换 MP4 和压缩视频是两件事',paragraphs:['转换格式主要解决播放、导入或音频提取问题；压缩主要解决文件体积问题。把 MOV 改成 MP4 不代表文件一定会变小，也不应该只修改文件扩展名。','想提高兼容性时打开格式转换工具；想减小体积时使用视频压缩。网页在你的设备中处理，适合先试用；大文件或持续批量任务可使用 Mac 桌面版，避免手机浏览器的内存和后台运行限制。']}
 ],related:['/guides/compress-video-to-mb','/guides/compress-video-for-wechat','/guides/mov-to-mp4']},
{
  "path": "/guides/mov-to-mp4",
  "title": "MOV 转 MP4｜在线转换与 Mac 操作指南 - 轻影",
  "description": "用轻影将 MOV 转为 MP4：选择视频、转换并保存副本。了解播放兼容性、画质与文件大小，以及手机或大文件转换失败时的处理方法。",
  "heading": "MOV 怎么转成 MP4？",
  "summary": "选择 MOV，转换为 MP4，检查结果后保存。",
  "tool": "/video-converter",
  "action": "开始转换 MP4",
  "updatedAt": "2026-12-01",
  "sections": [
    {
      "heading": "1. 选择 MOV 视频",
      "paragraphs": [
        "打开格式转换，选择 MP4，再拖入 MOV 文件或点击“选择视频”。网页单个文件限 500 MB，原文件会保留。"
      ]
    },
    {
      "heading": "2. 转换并保存",
      "paragraphs": [
        "点击“转换为 MP4”，完成后保存新文件。例如，trip.mov 会导出为 trip_converted.mp4。修改文件扩展名无法完成转换。"
      ]
    },
    {
      "heading": "3. 检查播放和画面",
      "paragraphs": [
        "用实际要播放或剪辑的软件打开结果，检查声音、颜色与字幕。当前 MP4 输出使用 H.264 视频与 AAC 音频；透明背景、HDR 和多音轨素材需要单独检查。"
      ]
    },
    {
      "heading": "4. 文件很大，或转换后没变小",
      "paragraphs": [
        "MP4 文件不一定比 MOV 小。需要减小体积时，使用视频压缩；手机内存不足、浏览器中断或文件超过 500 MB 时，改用 Mac 桌面版。"
      ]
    }
  ],
  "related": [
    "/guides/compress-video",
    "/guides/video-to-mp3",
    "/guides/save-video-on-phone"
  ]
},
{
  "path": "/guides/video-to-mp3",
  "title": "视频怎么提取 MP3？本地文件与分享链接 - 轻影",
  "description": "用轻影从本地视频或公开作品链接导出 MP3。了解音轨、背景音乐、视频转文字的区别，以及没有声音或文件太大时怎么办。",
  "heading": "视频里的声音，怎么保存成 MP3？",
  "summary": "本地视频直接转换；分享链接解析后选择 MP3。",
  "tool": "/video-converter",
  "actionPath": "/video-converter?format=mp3",
  "action": "提取 MP3 音频",
  "updatedAt": "2026-12-01",
  "sections": [
    {
      "heading": "1. 从本地视频提取",
      "paragraphs": [
        "打开格式转换并选择 MP3，添加视频后点击“转换为 MP3”。例如，trip.mov 会生成 trip_converted.mp3，原视频保留。"
      ]
    },
    {
      "heading": "2. 从分享链接提取",
      "paragraphs": [
        "在视频下载中粘贴公开作品链接，点击“解析链接”，选择“MP3 音频”并保存。作品的登录、地区和访问限制仍可能导致解析失败。"
      ]
    },
    {
      "heading": "3. 确认需要声音还是文字",
      "paragraphs": [
        "MP3 包含原视频的声音和背景音乐。需要口播文字时使用“提取文案”；需要带时间的文字时导出 SRT 字幕。"
      ]
    },
    {
      "heading": "4. 没有声音或处理失败",
      "paragraphs": [
        "先播放原视频，确认有可用音轨。网页单个文件限 500 MB；大文件或浏览器中断时可用 Mac 桌面版。完成后试听开头和结尾，再使用或分享。"
      ]
    }
  ],
  "related": [
    "/guides/mov-to-mp4",
    "/guides/video-to-text"
  ]
},
{
  "path": "/guides/remove-video-subtitles",
  "title": "视频怎么去字幕？区分字幕轨与画面字幕 - 轻影",
  "description": "去字幕前先判断类型：可关闭的字幕轨可直接移除，已经在画面上的文字需要框选修补。用轻影选择正确工具、预览效果并保存副本。",
  "heading": "视频去字幕，先看字幕能否关闭",
  "summary": "可关闭的字幕用移除字幕轨；画面里的文字用选区修补。",
  "tool": "/video-repair",
  "action": "打开去字幕工具",
  "updatedAt": "2026-12-01",
  "sections": [
    {
      "heading": "1. 在播放器里判断类型",
      "paragraphs": [
        "试着关闭播放器的字幕。文字消失，通常是独立字幕轨或外部字幕文件；关闭后仍能看到的文字，已经属于视频画面。"
      ]
    },
    {
      "heading": "2. 移除可关闭的字幕轨",
      "paragraphs": [
        "打开画面修复，选择视频并点击“移除独立字幕轨”，再开始处理。若字幕来自单独的 SRT 文件，关闭该字幕文件即可。"
      ]
    },
    {
      "heading": "3. 修补画面里的字幕",
      "paragraphs": [
        "选择“去除内容”，在视频上框住字幕位置。文字只在部分时间出现时设置对应时间段；先预览，再导出。复杂背景和运动画面可能留下修补痕迹。"
      ]
    },
    {
      "heading": "4. 检查结果再保存",
      "paragraphs": [
        "播放字幕出现过的片段，检查画面、声音与时间是否正常，再保存处理后的副本。生成或下载 SRT 只会得到字幕文件，不会自动清除画面文字。"
      ]
    }
  ],
  "related": [
    "/guides/video-translation",
    "/guides/video-to-text"
  ]
},
{
  "path": "/guides/video-translation",
  "title": "视频怎么翻译成英文？AI 英文配音指南 - 轻影",
  "description": "将中文视频翻译成英文配音，无需准备英文稿。了解 Mac 版如何保留原音色，以及网页时长、字幕和背景音乐的限制。",
  "heading": "中文视频怎么生成英文配音？",
  "summary": "选视频、生成英文配音、预览保存，不额外叠加字幕。",
  "tool": "/ai-studio",
  "actionPath": "/ai-studio?mode=language",
  "action": "视频翻译",
  "updatedAt": "2026-12-27",
  "sections": [
    {
      "heading": "现在支持什么语言？",
      "paragraphs": [
        "轻影把中文语音翻译成英文配音。只想保留中文原话，可用「视频提取文案」导出文字。视频翻译不做口型同步。"
      ]
    },
    {
      "heading": "怎么生成英文视频？",
      "paragraphs": [
        "打开 AI 创作，选择本地视频，或从下载结果点击“视频翻译”。点击“生成英文视频”，完成后预览并保存成片。切换到其他工具后任务仍继续，返回 AI 创作即可查看。"
      ]
    },
    {
      "heading": "能保留说话人的音色吗？",
      "paragraphs": [
        "在 Apple Silicon Mac（macOS 14 及以上）上选择“保留原音色”并确认授权，或选用已保存的音色。网页版使用默认英文配音。"
      ]
    },
    {
      "heading": "会叠加字幕或保留背景音乐吗？",
      "paragraphs": [
        "AI 创作的视频翻译不新增字幕；原画面已有的字幕不会被翻译或去除。英文配音会替换原声和背景音乐。若需要单独制作英文字幕，可使用画面修复中的字幕配音工具。"
      ]
    },
    {
      "heading": "网页和 Mac 有什么限制？",
      "paragraphs": [
        "网页版视频翻译限 60 秒、200 MB，较长视频请使用 Mac 桌面版。首次使用可能需要准备模型；视频在本机合成。英文配音可能存在识别、译意或发音误差，保存前先试听。"
      ]
    }
  ],
  "related": [
    "/guides/ai-video-clips",
    "/guides/voice-cloning",
    "/guides/video-to-text"
  ]
},
{
  "path": "/guides/voice-cloning",
  "title": "Mac 音色复刻与文字转语音｜生成 WAV 配音 - 轻影",
  "description": "在轻影 Mac 版从音频或视频复刻本人或已获授权的声音，也可选用三种原创音色。输入文字生成配音，试听后保存 WAV，了解模型下载与本机样本管理。",
  "heading": "如何在 Mac 上用自己的声音配音？",
  "summary": "用本人或已获授权的声音朗读文字，试听后保存为 WAV。",
  "tool": "/ai-studio",
  "actionPath": "/#desktop",
  "action": "获取 Mac 版",
  "updatedAt": "2026-12-28",
  "sections": [
    {
      "heading": "网页版能复刻声音吗？",
      "paragraphs": [
        "音色工作室仅限 Apple Silicon Mac，需 macOS 14 及以上。首次下载复刻模型约 1.76 GB，内存 16 GB 及以上自动使用高精度版，约 3.15 GB。原创音色约 2.36 GB。"
      ]
    },
    {
      "heading": "怎样从视频或录音提取音色？",
      "paragraphs": [
        "在「AI 创作」打开「音色工作室」，选择「从音视频提取」。选取文件并确认授权后，可用示例试听。没有录音时，可选三种原创音色。",
        "轻影会在前 30 秒内减弱配乐，选取 3–15 秒人声。建议使用单人、少配乐的录音。"
      ]
    },
    {
      "heading": "怎样把文字转成 WAV 配音？",
      "paragraphs": [
        "输入最多 300 字，点击「生成配音」。试听后点击「WAV」保存。"
      ]
    },
    {
      "heading": "下次还能用同一个音色吗？",
      "paragraphs": [
        "勾选保存后，样本和对应文字会存入本机「我的音色」，也可用于视频翻译。清理模型不会删除样本，请在音色工作室单独删除。"
      ]
    }
  ],
  "related": [
    "/guides/video-translation",
    "/guides/video-to-mp3",
    "/guides/video-to-text"
  ]
},
{
  "path": "/guides/ai-video-clips",
  "title": "长视频怎么自动生成短片？AI 智能切片指南 - 轻影",
  "description": "用轻影智能切片自动选择连续片段并生成短视频，保留原画面和原声，不新增字幕。不用选时间点或编辑时间轴，可切换候选或生成 30 秒以内版本。",
  "heading": "长视频怎么自动生成短片？",
  "summary": "自动选段和剪辑，保留原画面与原声，不新增字幕。",
  "tool": "/ai-studio",
  "actionPath": "/ai-studio?mode=clip",
  "action": "智能切片",
  "updatedAt": "2026-12-27",
  "sections": [
    {
      "heading": "智能切片会做什么？",
      "paragraphs": [
        "轻影按语音时间戳选出最多三个互不重叠的片段，先生成第一条。每条默认不超过 60 秒，保留原声，不加字幕。"
      ]
    },
    {
      "heading": "怎么生成和切换短片？",
      "paragraphs": [
        "在 AI 创作选择视频和“智能切片”，点击“生成短片”。有多个候选时用“换个版本”查看下一条；当前片段超过 30 秒时，可点“更短一点”生成 30 秒以内版本。完成后直接保存成片。"
      ]
    },
    {
      "heading": "会自动加字幕或删除原字幕吗？",
      "paragraphs": [
        "不会额外叠加字幕，也不会删除烧录在原画面里的文字。切片保留原视频的画幅、画面内容和原声，重新编码可能影响画质与文件大小；它不是无损剪切或字幕去除工具。"
      ]
    },
    {
      "heading": "素材限制和隐私是什么？",
      "paragraphs": [
        "网页版视频限 200 MB，短片最高 720p／24 帧；Mac 短片长边最高 1920。长素材更适合桌面版，识别与选段需要可理解的人声。选段时，带时间戳的文案会发送至 DeepSeek；视频在当前设备合成。"
      ]
    }
  ],
  "related": [
    "/guides/video-translation",
    "/guides/video-to-text",
    "/guides/compress-video"
  ]
}
,{
  "path": "/guides/compress-video-for-wechat",
  "title": "微信视频太大发不出去？压缩后再分享 - 轻影",
  "description": "视频太大无法通过微信发送时，用轻影压缩本地视频、比较实际大小并保存副本；了解画质选择、文件发送和手机浏览器限制。",
  "heading": "视频太大，微信发不出去怎么办？",
  "summary": "先压缩副本，再按微信当前提示检查大小和格式。",
  "tool": "/video-compressor",
  "action": "打开视频压缩",
  "updatedAt": "2026-12-12",
  "sections": [
    {
      "heading": "先看发送失败的原因",
      "paragraphs": [
        "如果微信提示文件过大，先用视频压缩减小体积。如果提示格式不支持，可先转换为 MP4；格式转换不保证体积变小。发送限制会随客户端和发送方式变化，以你当前看到的提示为准。"
      ]
    },
    {
      "heading": "从原视频生成较小副本",
      "paragraphs": [
        "选择原视频，先使用默认压缩设置。完成后比较结果大小；仍然太大时，再从原文件尝试更强压缩或降低分辨率。不要反复压缩上一轮成片。"
      ]
    },
    {
      "heading": "检查字幕和声音，再保存",
      "paragraphs": [
        "播放结果，检查小字、人物、运动画面和声音。只有体积和画质都满足需要时，才保存这份副本。压缩通常会损失细节，不能保证固定比例或完全无损。"
      ]
    },
    {
      "heading": "保存后回到微信发送",
      "paragraphs": [
        "网页生成结果后需要先保存到设备，再回到微信选择文件或视频。轻影不会替你自动发送。若手机浏览器处理中断，保持页面在前台；较大的文件可改用 Mac 版，原文件会保留。"
      ]
    }
  ],
  "related": [
    "/guides/compress-video-to-mb",
    "/guides/compress-video",
    "/guides/save-video-on-phone"
  ]
},
{
  "path": "/guides/compress-video-to-mb",
  "title": "怎么把视频压缩到 5 MB、10 MB 或 20 MB 以内？实测对比 - 轻影",
  "description": "用同一段 30 秒视频实测四组压缩设置，比较原分辨率、720p 和 480p 的文件大小。按发送上限选择画质，超出时从原视频重新压缩。",
  "heading": "视频要压到 5 MB、10 MB 或 20 MB，怎么选？",
  "summary": "轻影按画质压缩，不能指定精确大小。以下是同一段 30 秒视频的实测结果。",
  "tool": "/video-compressor",
  "guideOnly": true,
  "action": "打开视频压缩",
  "updatedAt": "2026-12-27",
  "sections": [
    {
      "heading": "20 MB 以内，先保留原分辨率",
      "paragraphs": [
        "在「视频压缩」中添加视频，选择「标准」和原始分辨率。测试片从 28.58 MB 压到 11.85 MB，保留了 1080p。"
      ]
    },
    {
      "heading": "10 MB 以内，试试 720p 高质量",
      "paragraphs": [
        "选择「高质量」和 720p，实测 6.01 MB。预览时留意字幕和小字能否看清。"
      ]
    },
    {
      "heading": "5 MB 以内，先试 720p 标准",
      "paragraphs": [
        "720p 搭配「标准」实测 3.28 MB。仍超限时可试 480p 和「高压缩」，同一测试片为 1.02 MB，细节损失更多。"
      ]
    },
    {
      "heading": "为什么我的结果不同？",
      "paragraphs": [
        "这里用轻影网页版压缩了 30 秒的合成测试片（1080p、24 帧/秒、含音轨）。时长、运动和画面细节都会影响体积。超限时换设置，点「重新压缩」即可从原片再试。"
      ]
    }
  ],
  "related": [
    "/guides/compress-video",
    "/guides/compress-video-for-wechat",
    "/guides/ai-video-clips"
  ]
}
] as const
export type Guide=typeof guides[number]
export const guideForPath=(path:string)=>guides.find(guide=>guide.path===path.replace(/\/+$/,''))
export const contentRouteForPath=(path:string)=>path==='/guides'?guideIndex:guideForPath(path)

export const guideActionPath=(guide:Guide):string=>'actionPath' in guide?guide.actionPath:guide.tool
