# 手机端测试报告

测试日期为 2026-12-20。

## 测试配置

- 390 × 844 CSS 像素
- Device Pixel Ratio 3
- 触控输入开启
- CPU 限速 4 倍
- 网络延迟 80ms
- 下载带宽 2Mbps
- 上传带宽 0.75Mbps
- 渲染画布 468 × 1012 像素

## 核心阶段性能

| 阶段 | 采样帧数 | 采样时长 | 平均 FPS | P50 帧间隔 | P95 帧间隔 | 超过 100ms 的帧 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 水晶入口 | 1378 | 8202ms | 167.9 | 6ms | 8ms | 0 |
| 晶洞收集 | 451 | 3050ms | 147.6 | 6ms | 8ms | 3 |
| 星球裂变 | 995 | 5687ms | 174.8 | 6ms | 6ms | 1 |

## 最后一幕逐帧对齐

参考片的 Collect 点击到 `String it` 出现约 2.65 秒。本轮在同一手机模拟配置下测得约 2.69 秒。

- 约 0.1–0.3 秒出现白闪和晶洞收束
- 约 1.0 秒盘面边缘进入画面
- 约 0.96–2.34 秒执行前快后缓的快速拉远，背景使用软焦和径向放射拖影
- 约 2.12 秒首次接触，约 2.29 秒和 2.57 秒完成两次阻尼回弹
- 约 2.68 秒回弹结束后才显示 `String it`
- 采用 `texture2D` 多采样和 LinearFilter，移动端不再依赖未生成的 mip LOD
- 过渡场景设置 lavender fallback，逐帧复核未发现黑帧

## 完整交互验收

本地 390 × 844 触控模拟器结果为 `open=1`、`enter=ok`、`plate=1`、`stringClicked=true`、`import=1`，page error 为 0。仅捕获到一个 Cloudflare RUM 外部请求失败，不影响应用。

操作链路保持为进入晶洞、手动 `Collect gem`、散落盘面、手动 `String it`、珠子沿弧线成环、成环后出现最终 CTA。

## 设计配方验收

- Aurora · Mira · Oslo · 18 颗 · 紫 / 海蓝宝 / 白水晶
- Tidal Pool · Kai · Tokyo · 18 颗 · 蓝虎眼 / 青提奶盖 / 白水晶
- Honeylight · Sofia · Lisbon · 18 颗 · 黄水晶 / 粉晶 / 白水晶
- 三组均使用现有库存图片与珠子 SKU，列表、行星、裂变、改款共用同一配方数组。

## 线上手机端验收

- 地址： https://omgemshop.com/
- 视口：390 × 844 CSS 像素，DPR 3，触控开启
- HTTP 状态：200
- page error：0
- request failed：0

## 结论

本轮针对最后一幕重新实现了急拉、边缘径向模糊、盘面虚焦、主珠缩小和真实回弹。最终 CTA 仍在 `String it` 完成后出现，没有改成自动串珠。

这份结果来自桌面 Edge 的手机设备模拟，包含触控、DPR3、CPU 限速和网络延迟。当前环境没有接入实体 iPhone 或 Android 手机，因此它不能替代实体设备验收。

## 本轮线上关键时刻复测

- 真实站点入口点击进入晶洞并完成 Collect
- 1200ms、1600ms、2000ms、2400ms 仍未显示 `String it`
- 2700ms 显示 `String it`
- HTTP 200、page error 0、request failed 0

线上复测结果：Collect、盘面散落、手动 String it、过渡中间态和最终 CTA 均通过。

