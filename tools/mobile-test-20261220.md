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
| 水晶入口 | 1267 | 8204ms | 154.3 | 6ms | 10ms | 0 |
| 晶洞收集 | 429 | 3017ms | 141.9 | 6ms | 9ms | 3 |
| 星球裂变 | 996 | 5687ms | 175.0 | 6ms | 6ms | 1 |

## 释放回弹阻尼

- 单方向滑动时镜头跟随手指
- 手指松开后停止继续长距离惯性滑行
- 释放瞬间产生短促反向位移
- 约 0.4–0.8 秒回到释放位置
- 专项测试中 `dragChanged=true`、`releaseRebound=true`、`returnToRest=true`
- canvas 使用 `touch-action: none`，页面滚动不会抢走手势

## 真实宇宙背景

- 主背景使用 NASA Scientific Visualization Studio 的随机星图
- 页面将星图处理成深蓝紫色纵向 WebP，保留真实银河结构和星点分布
- 来源页面为 [An Elsewhere Starfield](https://science.nasa.gov/svs/an-elsewhere-starfield/)
- Blender 5.0.1 使用 Cycles 和 AgX Medium High Contrast 渲染纵向星云后备层
- 后备层包含体积雾、柔和云带、细密星尘和少量半透明晶体星球
- 主文件为 `bg/universe-real-starfield.webp`
- Blender 后备为 `bg/universe-nebula-portrait-cycles-agx.webp`
- Blender 工程为 `tools/blender-universe-nebula-portrait-cycles-agx.blend`
- 业务星球和环带继续由 Three.js 实时渲染，保证点选和拖动交互

## 最后一幕逐帧对齐

参考片的 Collect 点击到 `String it` 出现约 2.65 秒。本轮在同一手机模拟配置下测得约 2.69 秒。

- 约 0.1–0.3 秒出现白闪和晶洞收束
- 约 1.0 秒盘面边缘进入画面
- 约 0.90–2.48 秒执行慢镜头拉远，背景使用软焦和径向放射拖影
- 约 2.12 秒首次接触，约 2.29 秒和 2.55 秒完成两次阻尼回弹
- 约 2.80 秒回弹结束后才显示 `String it`
- 未发现黑帧

## 旋转与设计配方

- 手链整体顺时针旋转
- 每颗珠子在环上独立自转
- Aurora、Tidal Pool、Honeylight 三组设计继续使用现有库存图片与珠子 SKU
- 列表、行星、裂变、改款共用同一配方数组

## 横向滑动阻尼

- 移动端横向跟手系数为 0.74，常规屏幕为 0.84
- 松手后沿横向继续产生短促余速，再由反向弹簧回到释放位置

## 线上验收

- 地址为 https://omgemshop.com/
- HTTP 状态为 200
- `universe.js?v=6` 返回 200，已包含 `springVTh`、`depthDust` 和 NASA 宽屏星图路径
- `universe-real-starfield.webp` 返回 200
- Canvas `touch-action` 为 `none`，释放拖拽不会被页面滚动抢走
- page error 为 0
- request failed 为 0

## 结论

本轮对应提交 2bd2f15，把释放后的手感改成了明显反向回弹并回到释放位置，背景改为真实 NASA 星图并叠加近、中、远三层视差星尘，Blender Cycles + AgX 作为星云和晶体后备层。测试来自桌面 Edge 的手机设备模拟，当前环境没有接入实体 iPhone 或 Android 手机，因此报告不能替代实体设备验收。

