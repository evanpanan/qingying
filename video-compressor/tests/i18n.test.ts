import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import ts from 'typescript'
import english from '../src/i18n/en.json'
import {t,getLocale,setRenderLocale,localizedPath,basePath,uiMessage} from '../src/i18n/core'
import {languageAlternates,localizedSearchPage,seoRoutes,pageSchema} from '../src/seo/routes'
test('语言切换翻译固定界面、动态用时，不改变用户内容和资源地址',()=>{
 try{setRenderLocale('en');assert.equal(t('视频下载'),'Download video');assert.equal(t('{0} 秒',[12]),'12s');assert.equal(t('正在下载 38%'),'Downloading 38%');assert.equal(t('我的作品【测试】.mp4'),'我的作品【测试】.mp4');assert.equal(t('移除 {0}',['视频下载']),'Remove 视频下载');assert.equal(localizedPath('/video-to-text'),'/en/video-to-text');assert.equal(localizedPath('/en/video-to-text'),'/en/video-to-text');assert.equal(localizedPath('/#desktop'),'/en#desktop');for(const path of ['/assets/index.js','/lightvid.svg?v=2#brand-mark','/cooper-avatar.jpg','/api/extract','https://example.com/a'])assert.equal(localizedPath(path),path);assert.equal(basePath('/en/video-to-text/'),'/video-to-text');assert.equal(uiMessage('正在下载并校验本机语音模型 · 88 MiB'),'Downloading the model…');setRenderLocale('zh');assert.equal(t('视频下载'),'视频下载');assert.equal(t('{0} 秒',[12]),'12 秒')}finally{setRenderLocale('zh')}
})
test('英文搜索页使用自引用规范链接和对应语言关系',()=>{
 try{setRenderLocale('en');for(const route of seoRoutes){const page=localizedSearchPage(route);assert(page.path.startsWith('/en'));assert(!/[\u3400-\u9fff]/.test(page.title+page.description));assert.equal(pageSchema(route).inLanguage,'en');assert.equal(pageSchema(route).url,'https://www.lightvid.app'+page.path);assert.equal(languageAlternates(page.path).en,'https://www.lightvid.app'+page.path);assert.equal(languageAlternates(page.path)['zh-CN'],'https://www.lightvid.app'+route.path)}}finally{setRenderLocale('zh')}
})
test('所有显式界面翻译都有英文内容，避免新增按钮退回中文',()=>{
 const dictionary:Record<string,string>=english;const missing:string[]=[]
 function inspect(folder:string){for(const name of readdirSync(folder,{withFileTypes:true})){const path=resolve(folder,name.name);if(name.isDirectory())inspect(path);else if(/\.tsx?$/.test(path)){const source=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);function visit(node:ts.Node){if(ts.isCallExpression(node)&&node.expression.getText(source)==='t'&&node.arguments[0]&&ts.isStringLiteralLike(node.arguments[0])){const key=node.arguments[0].text;if(/[\u3400-\u9fff]/.test(key)&&!dictionary[key])missing.push(key)}ts.forEachChild(node,visit)}visit(source)}}}
 inspect(resolve('src'));assert.deepEqual(missing,[]);assert.equal(getLocale(),'zh')
})

test('首次首页访问匹配系统语言，记住选择，保留明确的中英文链接',async()=>{
 const {preferredEntryLocale}=await import('../src/i18n/core')
 assert.equal(preferredEntryLocale('/',null,['en-US']),'en')
 assert.equal(preferredEntryLocale('/',null,['zh-TW','en']),'zh')
 assert.equal(preferredEntryLocale('/','zh',['en']),'zh')
 assert.equal(preferredEntryLocale('/','en',['zh']),'en')
 assert.equal(preferredEntryLocale('/en/video-repair','zh',['zh']),'en')
 assert.equal(preferredEntryLocale('/video-repair','en',['en']),'zh')
 assert.equal(preferredEntryLocale('/',null,[]),'zh')
 assert.equal(preferredEntryLocale('/',null,['en'],true),'en')
})

test('修复的空状态、选区与演示文案均有英文翻译',()=>{
 const code=readFileSync('src/lib/cleanup-state.ts','utf8')
 const messages=[...code.matchAll(/return '([^']*[\u3400-\u9fff][^']*)'/g)].map(match=>match[1])
 try{setRenderLocale('en');for(const message of [...messages,'去字幕／水印','试修用时 1.2 秒','浏览器处理范围已调整为 0.0–60.0 秒，较长视频可使用桌面版。','一个好链接','留在身边','灵感流动 · 自动演示','你好'])assert(!/[\u3400-\u9fff]/.test(t(message)),message)}finally{setRenderLocale('zh')}
})

test('日语字典完整且保留插值、用户内容及跨语言地址',async()=>{
 const {default:ja}=await import('../src/i18n/ja.json')
 const {preferredEntryLocale,uiError}=await import('../src/i18n/core')
 assert.deepEqual(Object.keys(ja),Object.keys(english))
 for(const [key,value] of Object.entries(ja)){
  assert(value.trim(),key)
  assert.deepEqual([...value.matchAll(/\{\d+\}/g)].map(x=>x[0]).sort(),[...key.matchAll(/\{\d+\}/g)].map(x=>x[0]).sort(),key)
 }
 assert.equal(preferredEntryLocale('/',null,['ja-JP']),'ja')
 assert.equal(preferredEntryLocale('/','en',['ja']),'en')
 assert.equal(preferredEntryLocale('/ja/video-repair','zh',['en']),'ja')
 assert.equal(preferredEntryLocale('/video-repair','ja',['ja']),'zh')
 assert.equal(preferredEntryLocale('/',null,['ja'],true),'ja')
 try{setRenderLocale('ja');assert.equal(t('视频下载'),'動画をダウンロード');assert.equal(t('{0} 秒',[12]),'12秒');assert.equal(t('私の動画【测试】.mp4'),'私の動画【测试】.mp4');assert.equal(localizedPath('/en/video-converter?format=mp3#result'),'/ja/video-converter?format=mp3#result');assert.equal(basePath('/ja/video-repair/'),'/video-repair');assert.equal(uiMessage('正在下载并校验本机语音模型 · 88 MiB'),'モデルをダウンロード中…');assert.match(uiError('无法读取未知测试内容'),/再試行/);for(const route of seoRoutes){assert.equal(pageSchema(route).inLanguage,'ja');assert.equal(localizedSearchPage(route).path,localizedPath(route.path));assert.notEqual(t(route.title),route.title)}}finally{setRenderLocale('zh')}
})
