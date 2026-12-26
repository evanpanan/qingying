import {creationFacts} from './creation-content'
import UsagePreference from '../components/UsagePreference';
import {localizedPath,t,uiLabel} from '../i18n/core'
import * as React from 'react';
import { guides } from './guides';
import { seoRoutes, type SeoRoute } from './routes';
import release from '../../release-notes.json';
export function ToolIntro({ route }: {
    route: SeoRoute;
}) { return <section className="seo-intro"><h1>{uiLabel(route.heading)}</h1></section>; }
export function ToolHelp({ route }: {
    route: SeoRoute;
}) {
    const related=guides.filter(guide => !('guideOnly' in guide) && (guide.tool === route.path || (route.path === '/video-converter' && guide.tool === '/video-compressor')));
    return <section className="seo-help seo-tool-help" aria-label={t("使用指南")}>
        <p>{t(route.summary)}</p>
        {route.path==='/ai-studio'&&<dl className="seo-creation-facts">{creationFacts.map(f=><div key={f.label}><dt>{t(f.label)}</dt><dd>{t(f.value)}</dd></div>)}</dl>}<ol>{route.steps.map(step => <li key={step}>{t(step)}</li>)}</ol>
        <nav aria-label={t("使用指南")}>{related.length ? related.map(guide => <a className="tool-guide-link" key={guide.path} href={localizedPath(guide.path)}>{t(guide.heading)} →</a>) : <a className="tool-guide-link" href={localizedPath('/guides')}>{t("使用指南")} →</a>}</nav>
    </section>;
}

export function SeoLinks({ variant = 'default' }: {
    variant?: 'default' | 'footer';
}) { return <React.Fragment><nav className={`seo-links${variant === 'footer' ? ' seo-links-footer' : ''}`} aria-label={t("轻影功能")}>{seoRoutes.map(route => <a key={route.path} href={localizedPath(route.path)}>{uiLabel(route.label)}</a>)}<a href={localizedPath("/guides")}>{t("使用指南")}</a><a href={localizedPath("/privacy")}>{t("隐私说明")}</a></nav></React.Fragment>; }
export function HomeIntro() { return <section className="hero-stage"><div className="hero-copy"><h1>{t("喜欢的视频，")}<br /><em>{t("留在你身边。")}</em></h1><a className="primary-button" href={localizedPath("/video-downloader")}>{t("从一个链接开始 →")}</a></div><div className="seo-intro"><h2>{t("视频下载与提取文案")}</h2><p>{t("粘贴链接，保存视频、MP3 或提取视频中的语音文案。")}</p><p>{t("抖音、小红书、B站、YouTube 等公开作品。")}</p><a href={localizedPath("/video-to-text")}>{t("提取视频文案 →")}</a><p>{t("下载、修复和提取文案。都在你的 Mac 上完成。")}</p><a href={localizedPath(`https://github.com/evanpanan/qingying/releases/download/v${release.version}/LightVid_${release.version}_aarch64.pkg`)}>{t("下载 macOS 版 →")}</a></div></section>; }
export function Privacy() { return <main className="seo-intro seo-privacy"><a className="seo-brand" href={localizedPath("/")}>{t("轻影 / LIGHTVID")}</a><h1>{t("隐私说明")}</h1><p>{t("网站使用 Cloudflare Web Analytics 了解访问量、来源和常用页面。轻影的统计代码不会上报你粘贴的视频链接、提取的文案、文件名或本地路径。")}</p><p>{t("统计用于了解网站访问情况，不记录表单中的内容。桌面软件不加载网站访问统计。")}</p><h2>{t("功能使用统计")}</h2><p>{t("轻影使用 PostHog 了解功能是否被使用、是否成功及大致耗时。统计仅包含固定的功能名称、结果、版本和网页或桌面来源，不上传视频链接、文案、文件名、原始报错或本地路径。不使用长期设备标识，也不进行屏幕录制或自动采集页面内容。")}</p><UsagePreference /><h2>{t("视频与记录")}</h2><p>{t("使用 AI 创作的智能切片时，带时间戳的文案会发送至轻影及 DeepSeek 用于自动选段；视频合成在当前设备完成。")}</p><p>{t("解析链接时，链接会发送给轻影及对应视频平台。视频转换和压缩在本机完成；网页提取文案时，仅音频会发送至轻影及 DeepSeek 语音识别服务。")}</p><p>{t("最近下载和文案记录保存在当前设备中，你可以在产品中清除。下载、另存的文件由你自行保管。")}</p><p><a href="https://developers.cloudflare.com/web-analytics/about/">{t("Cloudflare 的统计隐私说明 ↗")}</a></p><SeoLinks /></main>; }
