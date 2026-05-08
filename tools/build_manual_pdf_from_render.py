from pathlib import Path

from PIL import Image
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
RENDER_DIR = ROOT / "artifacts" / "manual_render"
OUTPUT = ROOT / "artifacts" / "Naval Operations Manual.pdf"


def main():
    pages = sorted(RENDER_DIR.glob("page-*.png"))
    if not pages:
        raise SystemExit(f"No rendered pages found in {RENDER_DIR}")

    first_image = Image.open(pages[0])
    width, height = first_image.size
    pdf = canvas.Canvas(str(OUTPUT), pagesize=(width, height))

    for page in pages:
        image = Image.open(page)
        img_width, img_height = image.size
        pdf.setPageSize((img_width, img_height))
        pdf.drawImage(ImageReader(image), 0, 0, width=img_width, height=img_height)
        pdf.showPage()

    pdf.save()
    print(OUTPUT)


if __name__ == "__main__":
    main()
