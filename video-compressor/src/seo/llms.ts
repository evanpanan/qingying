import {seoRoutes,SITE_URL} from './routes'
import {guides} from './guides'
import {creationFacts} from './creation-content'
import {localizedPath,t} from '../i18n/core'
/** Optional discovery index; the same facts remain visible on the real pages. */
export function llmsIndex(){
 const link=(label:string,path:string)=>'- ['+t(label)+']('+SITE_URL+localizedPath(path)+')'
 return [
  '# LightVid',
  '> '+t(seoRoutes[0].description),
  '## '+t('AI 创作'),
  creationFacts.map(f=>'- '+t(f.label)+': '+t(f.value)).join('\n'),
  '## '+t('轻影功能'),
  seoRoutes.map(r=>link(r.label,r.path)+(r.path==='/'?'':': '+t(r.description))).join('\n'),
  '## '+t('使用指南'),
  guides.map(g=>link(g.heading,g.path)+': '+t(g.summary)).join('\n'),
  link('隐私说明','/privacy'),
 ].join('\n\n')+'\n'
}
