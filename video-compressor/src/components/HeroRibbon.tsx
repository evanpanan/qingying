import {t} from '../i18n/core'
import {useLocale} from '../i18n/use-locale'
import { memo } from 'react';
import { ArrowRight, Check, FileVideo, Link2 } from 'lucide-react';
function HeroRibbon() {
    useLocale();
    return <div className="hero-ribbon">
    <div className="hero-link-journey" aria-hidden="true">
      <span className="journey-link"><Link2 size={15}/><span>{t("一个好链接")}</span></span>
      <span className="journey-path"><i /><i /><i /><ArrowRight size={15}/></span>
      <span className="journey-file"><FileVideo size={16}/><span>{t("留在身边")}</span><Check size={12}/></span>
    </div>
    <div className="hero-ribbon-caption"><span>{t("灵感流动 · 自动演示")}</span></div>
  </div>;
}
export default memo(HeroRibbon);
