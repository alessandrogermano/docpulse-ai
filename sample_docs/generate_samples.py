"""Gera 3 PDFs de notas fiscais/faturas fictícias para testar o upload no DocPulse AI."""

from dataclasses import dataclass
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas


@dataclass(frozen=True)
class SampleInvoice:
    filename: str
    invoice_number: str
    issue_date: str
    issuer_name: str
    issuer_tax_id: str
    issuer_address: str
    customer_name: str
    category_hint: str
    items: list[tuple[str, int, float]]


SAMPLES = [
    SampleInvoice(
        filename="nf_01_cloud_hosting.pdf",
        invoice_number="NF-2026-00142",
        issue_date="15/10/2026",
        issuer_name="Nimbus Cloud Brasil Servicos Ltda.",
        issuer_tax_id="12.345.678/0001-90",
        issuer_address="Av. Paulista, 1500 - Bela Vista, Sao Paulo - SP",
        customer_name="DocPulse Tecnologia S.A.",
        category_hint="Infraestrutura Cloud",
        items=[
            ("Cluster Kubernetes Gerenciado (3 nos vCPU-4)", 1, 1450.00),
            ("Banco PostgreSQL Gerenciado + Backups Automaticos", 1, 620.50),
            ("Armazenamento S3 Object Storage (500 GB) + Egress", 1, 189.50),
        ],
    ),
    SampleInvoice(
        filename="nf_02_software_saas.pdf",
        invoice_number="INV-2026-0891",
        issue_date="08/11/2026",
        issuer_name="Apex SaaS Solutions S.A.",
        issuer_tax_id="98.765.432/0001-10",
        issuer_address="Rua dos Pinheiros, 870 - Pinheiros, Sao Paulo - SP",
        customer_name="DocPulse Tecnologia S.A.",
        category_hint="Software e Licencas",
        items=[
            ("Licenca Plataforma de Observabilidade Pro (Assentos)", 10, 149.00),
            ("Modulo de Alertas e Logs Retencao 30 dias", 1, 390.00),
        ],
    ),
    SampleInvoice(
        filename="nf_03_consultoria_ti.pdf",
        invoice_number="NFS-e 004512",
        issue_date="03/12/2026",
        issuer_name="Vertice Engenharia Digital Ltda.",
        issuer_tax_id="45.111.222/0001-55",
        issuer_address="Av. Brigadeiro Faria Lima, 3200 - Itaim Bibi, Sao Paulo - SP",
        customer_name="DocPulse Tecnologia S.A.",
        category_hint="Servicos e Consultoria",
        items=[
            ("Consultoria de Arquitetura Cloud e FinOps (Horas)", 24, 220.00),
            ("Auditoria de Seguranca e Hardening de Containers", 1, 1850.00),
        ],
    ),
]


def _format_brl(value: float) -> str:
    formatted = f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {formatted}"


def render_invoice_pdf(invoice: SampleInvoice, output_path: Path) -> None:
    """Desenha uma nota fiscal fictícia limpa e com texto selecionável."""
    c = canvas.Canvas(str(output_path), pagesize=A4)
    width, height = A4

    # Cabeçalho
    c.setFillColor(colors.HexColor("#0F172A"))
    c.rect(0, height - 38 * mm, width, 38 * mm, fill=1, stroke=0)

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 18)
    c.drawString(20 * mm, height - 18 * mm, "NOTA FISCAL DE SERVICOS ELETRONICA")
    c.setFont("Helvetica", 10)
    c.drawString(20 * mm, height - 26 * mm, f"Documento Fiscal: {invoice.invoice_number}")
    c.drawRightString(width - 20 * mm, height - 26 * mm, f"Data de Emissao: {invoice.issue_date}")

    # Dados do Emissor
    y = height - 52 * mm
    c.setFillColor(colors.HexColor("#1E293B"))
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "EMISSOR / FORNECEDOR")
    c.setFont("Helvetica", 10)
    c.drawString(20 * mm, y - 6 * mm, f"Razao Social: {invoice.issuer_name}")
    c.drawString(20 * mm, y - 12 * mm, f"CNPJ: {invoice.issuer_tax_id}")
    c.drawString(20 * mm, y - 18 * mm, f"Endereco: {invoice.issuer_address}")

    # Dados do Tomador
    y -= 30 * mm
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, y, "TOMADOR DO SERVICO")
    c.setFont("Helvetica", 10)
    c.drawString(20 * mm, y - 6 * mm, f"Cliente: {invoice.customer_name}")
    c.drawString(20 * mm, y - 12 * mm, f"Natureza da Despesa: {invoice.category_hint}")

    # Tabela de Itens
    y -= 28 * mm
    c.setFillColor(colors.HexColor("#E2E8F0"))
    c.rect(20 * mm, y - 2 * mm, width - 40 * mm, 8 * mm, fill=1, stroke=0)

    c.setFillColor(colors.HexColor("#0F172A"))
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(22 * mm, y, "DESCRICAO DO ITEM / SERVICO")
    c.drawRightString(width - 75 * mm, y, "QTD")
    c.drawRightString(width - 48 * mm, y, "VLR. UNIT.")
    c.drawRightString(width - 22 * mm, y, "SUBTOTAL")

    y -= 9 * mm
    total_amount = 0.0
    c.setFont("Helvetica", 9.5)

    for description, qty, unit_price in invoice.items:
        subtotal = qty * unit_price
        total_amount += subtotal
        c.drawString(22 * mm, y, description)
        c.drawRightString(width - 75 * mm, y, str(qty))
        c.drawRightString(width - 48 * mm, y, _format_brl(unit_price))
        c.drawRightString(width - 22 * mm, y, _format_brl(subtotal))
        y -= 7 * mm

    # Linha e Total Geral
    y -= 4 * mm
    c.setStrokeColor(colors.HexColor("#94A3B8"))
    c.line(20 * mm, y, width - 20 * mm, y)

    y -= 9 * mm
    c.setFont("Helvetica-Bold", 12)
    c.drawString(22 * mm, y, "VALOR TOTAL DA NOTA FISCAL:")
    c.drawRightString(width - 22 * mm, y, _format_brl(total_amount))

    # Rodapé
    c.setFont("Helvetica-Oblique", 8.5)
    c.setFillColor(colors.HexColor("#64748B"))
    c.drawString(
        20 * mm,
        20 * mm,
        "Documento ficticio gerado exclusivamente para testes do sistema DocPulse AI.",
    )

    c.showPage()
    c.save()


def main() -> None:
    output_dir = Path(__file__).resolve().parent
    for invoice in SAMPLES:
        target = output_dir / invoice.filename
        render_invoice_pdf(invoice, target)
        print(f"PDF gerado: {target}")


if __name__ == "__main__":
    main()
