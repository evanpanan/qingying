import {seoRoutes,SITE_URL} from './routes'
import {guides} from './guides'
import {creationFacts} from './creation-content'
import {localizedPath,t} from '../i18n/core'
/** Optional discovery index; the same facts remain visible on the real pages. */
export function llmsIndex(){
 const url=(path:string)=>SITE_URL+localizedPath(path)
 return '# LightVid\n\n> '+t('选择视频，一键生成英文配音或保留原声的短片。')+'\n\n## '+t('AI 创作')+'\n\n'+creationFacts.map(f=>'- '+t(f.label)+': '+t(f.value)).join('\n')+'\n\n## '+t('轻影功能')+'\n\n'+seoRoutes.map(r=>'- ['+t(r.label)+']('+url(r.path)+'): '+t(r.description)).join('\n')+'\n\n## '+t('使用指南')+'\n\n'+guides.map(g=>'- ['+t(g.heading)+']('+url(g.path)+')').join('\n')+'\n\n- ['+t('隐私说明')+']('+url('/privacy')+')\n'
}
