[![织间 Zhijian · 商品详情页工作台。蓝花小调模板的左侧是图层列表，中间是编辑画布，右侧是分页预览。](docs/showcase/workbench.jpg)](docs/showcase/workbench.jpg)

<p align="center">
  <strong>用织间 Zhijian 把商品详情长图做成模板，换一组照片就能复用原来的排版。</strong>
</p>
<p align="center">
  <a href="#换图演示">换图演示</a>　·　  <a href="https://github.com/woduzishengji/Zhijian/raw/main/docs/showcase/tutorial.mp4">下载完整视频（3 分 18 秒）</a>　·　  <a href="#本地运行">本地运行</a>　·　  <a href="./使用说明.md">使用说明</a>
</p>

## 换图演示

在「触感体验」模板中选中主图，换上另一款床品。织间会沿用原来的图位和文案布局，还可以对比换图前后的页面配色。

[![9 秒换图演示。选中床品主图，上传新照片，打开效果对比。点击下载完整教程。](docs/showcase/replace.gif)](https://github.com/woduzishengji/Zhijian/raw/main/docs/showcase/tutorial.mp4)

**[完整上手教程](docs/showcase/tutorial.mp4)**　MP4 · 1080p · 约 15 MB　｜　[直接下载](https://github.com/woduzishengji/Zhijian/raw/main/docs/showcase/tutorial.mp4)

| 视频进度 | 操作 | 视频进度 | 操作 |
| :--- | :--- | :--- | :--- |
| 00:00 | 操作预览 | 01:45 | 校对识别结果，编辑文字 |
| 00:11 | 首次打开工作台 | 02:04 | 保存作品、预览和导出 PDF |
| 00:26 | 上传长图，制作模板 | 02:37 | 批量替换商品图 |
| 01:00 | 替换主图，调整裁切和配色 | 03:07 | 备份作品 |

## 本地运行

织间在浏览器里完成图片处理和 OCR 文字识别。构建一次后，单个 HTML 文件就能离线使用，商品图无需上传到服务器。

1. 在仓库顶部选择 **Code → Download ZIP**，解压后进入包含 `build.py` 的目录。
2. 使用 Python 3.9 或更高版本运行下面的命令。构建只用到 Python 标准库。

   ```sh
   python build.py
   ```

3. 回到**上一级目录**，用 Chrome 或 Edge 打开 `织间-详情页工作台.html`。

第一次体验可以直接打开上图中的「蓝花小调」。选中左侧的「首屏整床」，在右侧上传商品图，再点「预览」查看整页效果。

## 用自己的商品图制作详情页

| 步骤 | 在工作台中操作 |
| --- | --- |
| 制作模板 | 导入 JPG、PNG 或 WebP 长图，也可以按顺序拼接多张切片。检查自动识别的图位，拖动边角校准范围。 |
| 替换图片 | 单张替换或批量上传，调整裁切位置、缩放和边缘过渡。需要统一色调时，打开页面配色联动。 |
| 修改文案 | 搜索文字图层，对照底图校正 OCR 结果。导出前重点核对尺寸、价格和单位。 |
| 分页导出 | 在页面缩略图中检查分页，移除不需要的页面，保存可编辑作品并导出 PDF。 |

> **保存与备份**　模板和作品可以保存在浏览器或指定文件夹中。PDF 用于交付，继续编辑需要保留作品数据。换电脑前，请在存储管理中生成备份。

更多操作见[使用说明](使用说明.md)。离线文字识别使用 ONNX Runtime Web 和 PP-OCRv4，相关许可见 [ONNX Runtime](vendor/ORT-LICENSE.txt) 和 [PaddleOCR](vendor/PaddleOCR-LICENSE.txt)。
