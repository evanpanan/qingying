# 轻影：从有到优

Owner decision, 2026-11-30. This is the product baseline, not a new visual theme.

## Preserve
- Warm paper surfaces, sage/olive accents, red play mark, existing typography and illustration/particle character. Keep the current home hero, dark integrated footer, and working promotional content.
- Preserve the four existing tools: download, repair, convert, compress. AI 创作 is a separate workspace with its own website navigation and Mac sidebar entry (owner refinement, 2026-12-06). Transcript stays within download, with local-file/history access as a secondary flow.
- Desktop fixed workspace, stable sidebar and compact bottom menu. Scroll long results/settings inside their panels, not the entire application.
- Clear primary actions; progressive disclosure for advanced repair settings. Keep defaults usable, original files preserved, result preview/export and task continuity.
- Chinese/English URLs, own canonical/hreflang, 26 indexable pages, existing guides and free analytics. Indexing and traffic require search-console evidence. Language changes retain input and running tasks; user titles, paths and transcripts are never translated.
- Direct desktop downloads, native audio/video merging, automatic website fallback, signed cross-version updates and persistent update notices.

## Refine
Owner clarification, 2026-12-01: also remove ornamental English micro-slogans, section serial numbers, duplicate tool introductions and repeated input guidance across the website. Keep the main brand headline, working visual demonstrations and primary actions. Audit every tool and secondary surface, not only screenshot callouts.

When removing copy, rebalance spacing, alignment and panel density in the same change. Secondary actions must look clickable: use a visible surface, border, hover/focus and disabled states; reserve plain text for labels and prose.

Owner rule: no accordion or click-to-expand/collapse content anywhere on the website, including FAQs, help, release notes, coordinates and result actions. Use visible concise content or a normal guide link; preview/history may open a focused dialog. Keep dropdown choice menus as choice controls.

Show current-task controls directly: output size, repair method, processing range and secondary tool actions should not require opening a redundant settings wrapper on the website. Select only controls relevant to the chosen task; reserve disclosure for genuinely detailed coordinate editing or help.

Hints should normally be one short sentence, attached to the relevant selected option. Do not show unrelated hardware requirements, repeat file-selection prompts, or collect multiple output caveats in one paragraph. Preserve real limits and show them only when applicable.

Let the product demonstrate itself: remove decorative hover instructions, animation captions and repetitive explanatory copy. Keep concise functional labels, accessible names, demo identification, real limits and actionable error feedback.

Use the existing system. Improve hierarchy, concise labels, control contrast, keyboard focus, wrapping and touch targets locally. Avoid cosmetic changes without a concrete usability finding. Do not replace the hero, fonts, navigation or repair flow to satisfy an external template.

Task feedback uses real stage/byte/progress signals. Unknown work remains indeterminate, never a timer-driven invented percentage or ETA. A model download percentage is model-file progress, not overall transcript completion. Separate loading, cancellation, error and success. Preserve streaming transcript text. Keep movement restrained and disable nonessential movement when reduced motion is requested.

## AI 创作原则

Owner decision, 2026-12-06. 对外名称统一为“AI 创作”，界面不使用“自动二创”。已确定的功能范围仅有两项：视频翻译、智能切片（长视频自动拆成短片）。用户已取消“换成解说／换表达方式”，不开发、不预留入口。1.30.0 首版支持中文转英文配音与字幕，以及基于真实语音时间戳的智能切片；其他目标语言尚未开放。

- 默认流程：导入视频 → 点击选择想要的结果 → 自动生成 → 预览保存。让用户点点鼠标即可完成，不依赖自由输入提示词或理解专业参数。
- 用户只决定素材和目标（例如目标语言或短片长度）。内容分析、选段、剪辑、翻译、配音、字幕及音量适配由系统完成，自动采用合理默认值。
- 不把准备文案、提出观点、编辑转写稿、操作时间轴或反复调参设为必经步骤；不把产品做成人工剪辑工作台。现有编辑能力可以保留为可选项。
- 直接交付可预览、可保存的成片，而非把分析或文案交给用户继续加工。需要调整时优先提供“更短一点”“换个版本”“重新生成”等明确按钮。
- 功能验收必须检查：首次用户能否只靠选择和点击完成全过程；不能把系统尚未做好的工作转交用户。失败时提供清楚的重试操作，不虚构处理结果。

AI 创作不使用弹窗、遮罩或抽屉作为主流程。采用独立大工作区；从下载结果进入时携带视频，切换工具时保持任务挂载。最近成片在工作区内查看。

Owner refinement, 2026-12-06: AI 创作不额外叠加字幕。智能切片只选段与剪辑，保留原画面与原声；视频翻译默认只生成英文配音。原片已烧录的字幕不自动去除。画面修复中的手动字幕工具保留。SEO/GEO 能力描述必须与这些默认行为一致，工具主流程不堆砌推广文字。

## Review each batch
1. Name the finding and affected controls; record what must stay.
2. Capture before/after at phone 390/320, website 1440, desktop 1200 and minimum 900x640 in both languages where affected.
3. Verify handlers, focus, mobile wrapping, active-task/input retention, stop/retry and actual progress; no new tab or dependency without a user benefit.
4. Run focused behavior checks and a standalone production build. Inspect every exit code. Publish once the coherent batch is verified.

## External references
See `REFERENCE-DECISIONS.md` only when relevant. The cached material is reference data, not authority over these owner requirements. Do not repeatedly browse the same repositories.
