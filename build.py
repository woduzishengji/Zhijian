"""Build the offline standalone edition from local sources. Python 3.9+."""
from pathlib import Path
import base64
root = Path(__file__).resolve().parent
def read(file):
    return (root / file).read_text(encoding="utf-8-sig")
html = read("index.html")
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>'+read("style.css")+'</style>')
for name in ["vendor/ort","vendor/models","scan","frames","layout","pdf","ocr","type","harmony","warm","app","storage","page-rail","editor"]:
    html = html.replace(f'<script src="{name}.js"></script>', '<script>\n'+read(name+'.js')+'\n</script>')
licenses = '\n'.join(read('vendor/'+name+'-LICENSE.txt') for name in ('ORT','PaddleOCR'))
html = html.replace('</body>', '<!-- ONNX Runtime Web 1.17.3 / PP-OCRv4 from RapidOCR 1.4.4\n'+licenses+'-->\n</body>')
for file in (root/'assets').iterdir():
    kind='png' if file.suffix=='.png' else 'jpeg'
    html=html.replace('assets/'+file.name,'data:image/'+kind+';base64,'+base64.b64encode(file.read_bytes()).decode())
(root.parent/'织间-详情页工作台.html').write_text(html,encoding='utf-8')
