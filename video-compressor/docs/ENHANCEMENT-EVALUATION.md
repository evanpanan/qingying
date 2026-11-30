# Enhancement evaluation — 2026-11-30

Decision: keep existing natural enhancement and Apple AI 2× as the shipped choices. Real-ESRGAN is evaluated, not integrated; no additional model, Python runtime or selector was added to the installer.

Sample: three portrait frames at different times from one public 32-second video, reduced to 320×426, output 640×852. This is a small engineering comparison, not a full-video or general quality claim.

Official Real-ESRGAN general-x4v3, v0.2.5.0, 4,885,111 bytes; SHA-256 8dc7edb9ac80ccdc30c3a5dca6616509367f05fbc184ad95b731f05bece96292. Source architecture blob 39460965c9c5ee9cd6eb41c50d33574cb8ba6e50 from https://github.com/xinntao/Real-ESRGAN. The model produces 4× and was resized to the same 2× comparison size. PyTorch MPS, four CPU threads.

Measured on this machine: natural end-to-end 0.067 s; Apple AI end-to-end 0.600 s for three frames; neural model load + three inferences 1.351 s (inferences 0.988/0.138/0.135 s). Native measurements include video/process IO; neural measurements exclude PNG IO, so these are not directly comparable throughput claims and must not be advertised as full-video FPS.

Visual inspection: Real-ESRGAN sharpened subtitle boundaries but also smoothed facial texture into flatter surfaces. Apple output retained a more natural appearance in this sample. That does not establish a universal winner. Temporal stability, full-resolution long video, HDR and diverse scenes were not validated for the candidate. The evidence is insufficient to replace the existing default.

Local reproduction/results: work/product-audit/v126/enhancement/results.json under the workspace; comparison PNGs alongside it. Keep these experiments outside the shipped app. Revisit only for a concrete quality requirement, with more varied footage and timing that includes equivalent IO.
