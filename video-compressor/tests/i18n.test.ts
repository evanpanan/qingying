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
