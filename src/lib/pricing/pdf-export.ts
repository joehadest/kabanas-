import { formatCurrency } from '@/lib/utils/format';
import {
  CATEGORY_LABELS,
  ENERGY_TYPE_LABELS,
  type PricingProduct,
  type ProductCostBreakdown,
} from './types';

/**
 * Codifica uma string Unicode em literal PDF com WinAnsiEncoding (suporta acentos PT-BR, R$, °).
 */
function encodePdfText(input: string): string {
  const sanitized = input
    .replace(/\r\n/g, '\n')
    .replace(/[–—]/g, '-')
    .replace(/[•·]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  let out = '';
  for (let i = 0; i < sanitized.length; i += 1) {
    const code = sanitized.charCodeAt(i);
    if (code === 0x28 || code === 0x29 || code === 0x5c) {
      out += `\\${sanitized[i]}`;
    } else if (code >= 0x20 && code <= 0x7e) {
      out += sanitized[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, '0')}`;
    } else {
      out += ' ';
    }
  }
  return out;
}

function wrapText(text: string, maxChars: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'produto';
}

function formatQtyNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/**
 * Gera um PDF A4 válido (PDF 1.4, sem dependências externas) da Ficha Técnica do produto.
 */
export function buildTechSheetPdfBytes(
  product: PricingProduct,
  breakdown: ProductCostBreakdown,
  storeName: string
): Uint8Array {
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const MARGIN = 44;
  const CONTENT_W = PAGE_W - MARGIN * 2;

  const pages: string[][] = [[]];
  let y = PAGE_H - MARGIN;

  const currentPage = () => pages[pages.length - 1];

  const ensureSpace = (needed: number) => {
    if (y - needed < MARGIN + 24) {
      pages.push([]);
      y = PAGE_H - MARGIN;
    }
  };

  const drawText = (
    text: string,
    x: number,
    baselineY: number,
    options?: { font?: 'F1' | 'F2'; size?: number; rgb?: [number, number, number] }
  ) => {
    const font = options?.font ?? 'F1';
    const size = options?.size ?? 10;
    const [r, g, b] = options?.rgb ?? [0.1, 0.1, 0.1];
    currentPage().push(
      `BT /${font} ${size} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg 1 0 0 1 ${x.toFixed(2)} ${baselineY.toFixed(2)} Tm (${encodePdfText(text)}) Tj ET`
    );
  };

  const drawRightText = (
    text: string,
    rightX: number,
    baselineY: number,
    options?: { font?: 'F1' | 'F2'; size?: number; rgb?: [number, number, number] }
  ) => {
    const size = options?.size ?? 10;
    const approxWidth = text.length * size * 0.51;
    drawText(text, Math.max(MARGIN, rightX - approxWidth), baselineY, options);
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, width = 0.6, gray = 0.82) => {
    currentPage().push(
      `${width.toFixed(2)} w ${gray.toFixed(2)} G ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  };

  const drawRectFill = (x: number, bottomY: number, w: number, h: number, rgb: [number, number, number]) => {
    currentPage().push(
      `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
    );
  };

  const drawSectionHeader = (title: string) => {
    ensureSpace(28);
    y -= 6;
    drawText(title.toUpperCase(), MARGIN, y, { font: 'F2', size: 9, rgb: [0.54, 0.42, 0.1] });
    y -= 6;
    drawLine(MARGIN, y, PAGE_W - MARGIN, y, 0.8, 0.8);
    y -= 14;
  };

  // Cabeçalho dourado + título
  drawRectFill(MARGIN, y - 4, CONTENT_W, 4, [0.831, 0.686, 0.216]);
  y -= 20;
  drawText(`${storeName || 'Kabanas'} - FICHA TÉCNICA DE PRODUÇÃO`, MARGIN, y, {
    font: 'F2',
    size: 9,
    rgb: [0.54, 0.42, 0.1],
  });
  drawRightText(new Date().toLocaleDateString('pt-BR'), PAGE_W - MARGIN, y, {
    font: 'F1',
    size: 9,
    rgb: [0.4, 0.4, 0.4],
  });
  y -= 22;
  drawText(product.name, MARGIN, y, { font: 'F2', size: 18, rgb: [0.07, 0.07, 0.07] });
  y -= 16;
  drawText(
    `Categoria: ${CATEGORY_LABELS[product.category]}  |  Tempo de preparo: ${formatQtyNumber(product.prep_time_minutes)} min`,
    MARGIN,
    y,
    { font: 'F1', size: 10, rgb: [0.35, 0.35, 0.35] }
  );
  y -= 18;

  // Box resumo financeiro
  drawRectFill(MARGIN, y - 44, CONTENT_W, 48, [0.97, 0.96, 0.93]);
  const colW = CONTENT_W / 4;
  const kpis = [
    { label: 'CUSTO PRODUÇÃO', value: formatCurrency(breakdown.productionCost) },
    { label: 'CUSTO TOTAL REAL', value: formatCurrency(breakdown.realTotalCost) },
    { label: 'PREÇO DE VENDA', value: formatCurrency(breakdown.price) },
    { label: 'MARGEM / LUCRO', value: `${breakdown.marginPct.toFixed(1)}% (${formatCurrency(breakdown.profit)})` },
  ];
  kpis.forEach((kpi, idx) => {
    const x = MARGIN + idx * colW + 10;
    drawText(kpi.label, x, y - 12, { font: 'F2', size: 7.5, rgb: [0.45, 0.45, 0.45] });
    drawText(kpi.value, x, y - 30, { font: 'F2', size: 10.5, rgb: [0.1, 0.1, 0.1] });
  });
  y -= 60;

  // Especificações da categoria (Chopp / Espetinho / Porção)
  const specPairs: Array<[string, string]> = [];
  if (product.category === 'espetinho') {
    if (product.meat_weight_g != null) specPairs.push(['Peso da carne por espeto', `${formatQtyNumber(product.meat_weight_g)} g`]);
    if (product.side_weight_g != null) specPairs.push(['Peso do acompanhamento', `${formatQtyNumber(product.side_weight_g)} g`]);
    if (product.grill_time_minutes != null) specPairs.push(['Tempo na brasa', `${formatQtyNumber(product.grill_time_minutes)} min`]);
    if (product.doneness_point) specPairs.push(['Ponto ideal', product.doneness_point]);
  } else if (product.category === 'chopp') {
    if (product.chopp_volume_ml != null) specPairs.push(['Litragem', `${product.chopp_volume_ml} ml`]);
    if (product.ideal_temp) specPairs.push(['Temperatura ideal', product.ideal_temp]);
    if (product.cup_type) specPairs.push(['Tipo de copo', product.cup_type]);
    specPairs.push(['Perda de espuma considerada', `${product.foam_loss_pct.toFixed(1)}%`]);
  } else {
    if (product.portion_weight_g != null) specPairs.push(['Peso total da porção', `${formatQtyNumber(product.portion_weight_g)} g`]);
    if (product.serves_people != null) {
      specPairs.push(['Rendimento', `Serve ${product.serves_people} ${product.serves_people === 1 ? 'pessoa' : 'pessoas'}`]);
    }
  }

  if (specPairs.length > 0) {
    drawSectionHeader(`Padrão de serviço - ${CATEGORY_LABELS[product.category]}`);
    for (const [label, value] of specPairs) {
      ensureSpace(16);
      drawText(`${label}:`, MARGIN, y, { font: 'F2', size: 9.5, rgb: [0.25, 0.25, 0.25] });
      drawText(value, MARGIN + 170, y, { font: 'F1', size: 9.5, rgb: [0.1, 0.1, 0.1] });
      y -= 15;
    }
    y -= 6;
  }

  // Ingredientes
  drawSectionHeader('Ingredientes e quantidades exatas');
  drawText('INSUMO', MARGIN, y, { font: 'F2', size: 8.5, rgb: [0.45, 0.45, 0.45] });
  drawText('QUANTIDADE', MARGIN + 260, y, { font: 'F2', size: 8.5, rgb: [0.45, 0.45, 0.45] });
  drawRightText('CUSTO', PAGE_W - MARGIN, y, { font: 'F2', size: 8.5, rgb: [0.45, 0.45, 0.45] });
  y -= 6;
  drawLine(MARGIN, y, PAGE_W - MARGIN, y, 0.5, 0.85);
  y -= 13;

  if (breakdown.recipeLines.length === 0) {
    drawText('Nenhum insumo cadastrado.', MARGIN, y, { font: 'F1', size: 9.5, rgb: [0.45, 0.45, 0.45] });
    y -= 15;
  } else {
    for (const line of breakdown.recipeLines) {
      ensureSpace(16);
      const nameSuffix = line.foamLossAppliedPct !== null ? ` (c/ ${line.foamLossAppliedPct.toFixed(0)}% espuma)` : '';
      drawText(`${line.ingredientName}${nameSuffix}`, MARGIN, y, { font: 'F1', size: 9.5 });
      drawText(`${formatQtyNumber(line.quantity)} ${line.unit}`, MARGIN + 260, y, { font: 'F2', size: 9.5 });
      drawRightText(formatCurrency(line.totalCost), PAGE_W - MARGIN, y, { font: 'F1', size: 9.5 });
      y -= 15;
    }
  }
  y -= 6;

  // Equipamentos e mão de obra
  if (breakdown.equipmentLines.length > 0 || breakdown.laborLines.length > 0) {
    drawSectionHeader('Equipamentos e mão de obra');
    for (const eq of breakdown.equipmentLines) {
      ensureSpace(15);
      drawText(`${eq.equipmentName} (${ENERGY_TYPE_LABELS[eq.energyType]})`, MARGIN, y, { font: 'F1', size: 9.5 });
      drawText(`${formatQtyNumber(eq.usageMinutes)} min`, MARGIN + 260, y, { font: 'F1', size: 9.5 });
      drawRightText(formatCurrency(eq.totalCost), PAGE_W - MARGIN, y, { font: 'F1', size: 9.5 });
      y -= 15;
    }
    for (const labor of breakdown.laborLines) {
      ensureSpace(15);
      drawText(`Mão de obra: ${labor.roleName}`, MARGIN, y, { font: 'F1', size: 9.5 });
      drawText(`${formatQtyNumber(labor.minutes)} min`, MARGIN + 260, y, { font: 'F1', size: 9.5 });
      drawRightText(formatCurrency(labor.totalCost), PAGE_W - MARGIN, y, { font: 'F1', size: 9.5 });
      y -= 15;
    }
    y -= 6;
  }

  // Modo de preparo
  drawSectionHeader('Modo de preparo');
  const prepText = product.prep_method.trim() || 'Modo de preparo ainda não preenchido.';
  const prepLines = wrapText(prepText, 88);
  for (const line of prepLines) {
    ensureSpace(15);
    if (line) {
      drawText(line, MARGIN, y, { font: 'F1', size: 9.5, rgb: [0.15, 0.15, 0.15] });
    }
    y -= 14;
  }
  y -= 6;

  // Resumo de composição de custos
  drawSectionHeader('Composição de custos por unidade');
  const costRows: Array<[string, string, boolean?]> = [
    ['Custo de insumos', formatCurrency(breakdown.ingredientsCost)],
    ['Custo de gás / energia / carvão', formatCurrency(breakdown.energyCharcoalCost)],
    ['Custo de mão de obra', formatCurrency(breakdown.laborCost)],
    ['Custo de embalagem / copo / CO2', formatCurrency(breakdown.packagingCupCo2Cost)],
    [`Taxa do cartão / delivery (${breakdown.cardFeePct.toFixed(1)}%)`, formatCurrency(breakdown.cardFeeCost)],
    [`Rateio de custos fixos (${breakdown.fixedCostPct.toFixed(1)}%)`, formatCurrency(breakdown.fixedOverheadCost)],
    ['CUSTO TOTAL REAL POR UNIDADE', formatCurrency(breakdown.realTotalCost), true],
  ];

  for (const [label, value, bold] of costRows) {
    ensureSpace(16);
    if (bold) {
      drawLine(MARGIN, y + 10, PAGE_W - MARGIN, y + 10, 0.6, 0.7);
    }
    drawText(label, MARGIN, y, { font: bold ? 'F2' : 'F1', size: bold ? 10 : 9.5 });
    drawRightText(value, PAGE_W - MARGIN, y, { font: bold ? 'F2' : 'F1', size: bold ? 10 : 9.5 });
    y -= 15;
  }

  // Rodapé em todas as páginas
  pages.forEach((commands, idx) => {
    commands.push(
      `0.50 w 0.85 G ${MARGIN.toFixed(2)} ${(MARGIN - 4).toFixed(2)} m ${(PAGE_W - MARGIN).toFixed(2)} ${(MARGIN - 4).toFixed(2)} l S`
    );
    commands.push(
      `BT /F1 8 Tf 0.450 0.450 0.450 rg 1 0 0 1 ${MARGIN.toFixed(2)} ${(MARGIN - 16).toFixed(2)} Tm (${encodePdfText(
        `Precificação Inteligente · ${storeName || 'Kabanas'} · Página ${idx + 1} de ${pages.length}`
      )}) Tj ET`
    );
  });

  // Monta estrutura PDF 1.4
  const objects: string[] = [];
  const addObject = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pagesObjIdPlaceholder = addObject(''); // preenchido após criar páginas
  const pageIds: number[] = [];

  for (const commands of pages) {
    const stream = commands.join('\n');
    const contentId = addObject(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesObjIdPlaceholder} 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesObjIdPlaceholder - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesObjIdPlaceholder} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

export function downloadTechSheetPdf(
  product: PricingProduct,
  breakdown: ProductCostBreakdown,
  storeName: string
): void {
  const bytes = buildTechSheetPdfBytes(product, breakdown, storeName);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ficha-tecnica-${slugify(product.name)}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
