"""Render the Playwright fixture PDF for local visual QA (pypdfium2 + Pillow)."""
from pathlib import Path
import pypdfium2 as pdfium

folder = Path(__file__).resolve().parents[1] / 'screenshots'
with pdfium.PdfDocument(folder / 'report-preview.pdf') as pdf:
    if not 2 <= len(pdf) <= 60:
        raise ValueError('Unexpected fixture page count')
    for index, page in enumerate(pdf, 1):
        text = page.get_textpage().get_text_bounded()
        if len(text.strip()) < 60:
            raise ValueError(f'Blank page: {index}')
        image = page.render(scale=1.5).to_pil()
        image.save(folder / f'report-page-{index}.png')
        print(index, image.size, len(text))
        page.close()
