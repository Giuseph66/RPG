import { PDFCheckBox, PDFDocument, PDFName, PDFTextField, StandardFonts, TextAlignment, grayscale, type PDFFont, type PDFPage } from "pdf-lib";

export interface CharacterPdfData {
  name: string;
  fields: Record<string, string | number | boolean | undefined>;
  spells?: readonly { name: string; level?: number; prepared?: boolean }[];
  slots?: readonly { level: number; spent: number; total: number; kind: string }[];
  supplements?: readonly { title: string; lines: readonly string[] }[];
  portraitUrl?: string;
}

const spellRows = [13, 13, 13, 13, 9, 9, 9, 7, 7];
const fieldSuffix = (index: number) => index === 0 ? "" : String(index - 1);

function printable(font: PDFFont, text: string) {
  return Array.from(text.normalize("NFC"), (character) => {
    if (character === "\n") return character;
    if (/\s/u.test(character)) return " ";
    try {
      font.encodeText(character);
      return character;
    } catch {
      return character.normalize("NFKD").replace(/[^\x20-\x7E]/g, "") || "?";
    }
  }).join("");
}

function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  return text.split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      if (line && font.widthOfTextAtSize(line + " " + word, size) > width) {
        lines.push(line);
        line = "";
      }
      if (line) line += " ";
      for (const character of word) {
        if (line && font.widthOfTextAtSize(line + character, size) > width) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
    return lines;
  });
}

function sheetFrame(page: PDFPage, left: number, bottom: number, width: number, height: number) {
  const corner = 7;
  const right = left + width;
  const top = bottom + height;
  page.drawRectangle({ x: left + 4, y: bottom + 4, width: width - 8, height: height - 8, borderColor: grayscale(0.25), borderWidth: 0.5 });
  const points = [
    [left + corner, bottom], [right - corner, bottom], [right, bottom + corner], [right, top - corner],
    [right - corner, top], [left + corner, top], [left, top - corner], [left, bottom + corner],
  ] as const;
  points.forEach(([x, y], index) => {
    const [endX, endY] = points[(index + 1) % points.length]!;
    page.drawLine({ start: { x, y }, end: { x: endX, y: endY }, thickness: 1, color: grayscale(0) });
  });
}

async function addSupplementPages(
  pdf: PDFDocument,
  original: PDFPage,
  font: PDFFont,
  bold: PDFFont,
  name: string,
  sections: NonNullable<CharacterPdfData["supplements"]>,
  ribbonBytes: ArrayBuffer | Uint8Array,
) {
  // Crop from page 2 of the supplied template. An image keeps unrelated text
  // from that page out of the supplemental page's text and reading order.
  const ribbon = await pdf.embedPng(ribbonBytes);
  const { width, height } = original.getSize();
  const margin = 28;
  const panelWidth = width - 2 * margin;
  const rowHeight = 14;
  const panelHeading = 42;
  const contentTop = height - 124;
  let page: PDFPage | undefined;
  let top = contentTop;

  const addPage = () => {
    const output = pdf.addPage([width, height]);
    output.drawImage(ribbon, { x: 18, y: height - 115, width: 241, height: 102 });
    const printableName = printable(font, name).replaceAll("\n", " ");
    const nameSize = Math.min(17, 196 / Math.max(1, font.widthOfTextAtSize(printableName, 1)));
    output.drawText(printableName, { x: 44, y: height - 76, size: nameSize, font });
    sheetFrame(output, 266, height - 102, width - 294, 61);
    output.drawText("COMPLEMENTO DA FICHA", { x: 280, y: height - 69, size: 15, font: bold });
    output.drawText("DADOS ADICIONAIS DO PERSONAGEM", { x: 280, y: height - 86, size: 8, font });
    const pageNumber = String(pdf.getPageCount());
    output.drawText(pageNumber, { x: width / 2 - font.widthOfTextAtSize(pageNumber, 8) / 2, y: 20, size: 8, font });
    return output;
  };

  for (const { title, lines } of sections) {
    const rows = lines.filter(Boolean).flatMap((line) => wrap(font, printable(font, line), 10, panelWidth - 30));
    let offset = 0;
    while (offset < rows.length) {
      if (!page || top - margin < panelHeading + 2 * rowHeight) {
        page = addPage();
        top = contentTop;
      }
      const count = Math.min(rows.length - offset, Math.floor((top - margin - panelHeading) / rowHeight));
      const panelHeight = panelHeading + count * rowHeight;
      const bottom = top - panelHeight;
      sheetFrame(page, margin, bottom, panelWidth, panelHeight);
      const heading = printable(bold, (offset ? `${title} (continuação)` : title).toLocaleUpperCase("pt-BR"));
      page.drawText(heading, { x: margin + 14, y: top - 19, size: 9, font: bold });
      page.drawLine({ start: { x: margin + 14, y: top - 25 }, end: { x: width - margin - 14, y: top - 25 }, thickness: 0.5, color: grayscale(0.5) });
      rows.slice(offset, offset + count).forEach((line, index) => {
        page!.drawText(line, { x: margin + 14, y: top - 39 - index * rowHeight, size: 10, font });
      });
      top = bottom - 10;
      offset += count;
    }
  }
}

async function loadSupplementRibbon() {
  const response = await fetch(new URL("./character-form-ribbon.png", import.meta.url));
  if (!response.ok) throw new Error("Não foi possível carregar o cabeçalho do complemento.");
  return response.arrayBuffer();
}

export async function fillCharacterPdf(
  template: ArrayBuffer | Uint8Array,
  data: CharacterPdfData,
  loadRibbon: () => Promise<ArrayBuffer | Uint8Array> = loadSupplementRibbon,
) {
  const pdf = await PDFDocument.load(template);
  const form = pdf.getForm();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages = pdf.getPages();
  const first = pages[0]!;
  const fields = { ...data.fields };
  fields["Nome do Personagem"] ??= data.name;
  const supplements = [...data.supplements ?? []];
  const overflow: string[] = [];
  const extraSpells: string[] = [];

  // The supplied coin boxes are printed artwork with no AcroForm widgets.
  ["PC", "PP", "PE", "PO", "PL"].forEach((coin, index) => {
    const field = form.createTextField(coin);
    field.setAlignment(TextAlignment.Center);
    field.addToPage(first, { x: 229, y: 176 - index * 26, width: 30, height: 16, font, borderWidth: 0, borderColor: undefined, backgroundColor: undefined });
  });

  const putSpells = (level: number, count: number, start: number) => {
    const spells = data.spells?.filter((entry) => entry.level === level) ?? [];
    spells.forEach((spell, index) => {
      if (index >= count) {
        extraSpells.push(`${level === 0 ? "Truque" : `${level}º círculo`}: ${spell.name}${spell.prepared ? " (preparada)" : ""}`);
        return;
      }
      const row = start + index;
      if (level === 0) fields[`Turques${fieldSuffix(index)}`] = spell.name;
      else {
        fields[`Magia${fieldSuffix(row)}`] = spell.name;
        fields[`Check Box ${row === 0 ? 0 : row + 6}`] = spell.prepared;
      }
    });
  };

  putSpells(0, 8, 0);
  let start = 0;
  spellRows.forEach((count, index) => {
    const level = index + 1;
    putSpells(level, count, start);
    start += count;
    const slots = data.slots?.filter((slot) => slot.level === level);
    if (!slots?.length) return;
    const normal = slots.filter((slot) => slot.kind !== "pact");
    const shown = normal.length ? normal : slots;
    fields[`Total de Espaços Nível ${level}`] = shown.reduce((total, slot) => total + slot.total, 0);
    fields[`Espaços Usados${fieldSuffix(index)}`] = shown.reduce((spent, slot) => spent + slot.spent, 0);
  });

  const pactSlots = data.slots?.filter((slot) => slot.kind === "pact") ?? [];
  if (pactSlots.length) supplements.push({
    title: "Magia de pacto",
    lines: pactSlots.map((slot) => `${slot.level}º círculo: ${slot.total - slot.spent}/${slot.total} disponíveis`),
  });
  for (const spell of data.spells ?? []) {
    if (spell.level === undefined || spell.level < 0 || spell.level > 9) extraSpells.push(spell.name);
  }
  if (extraSpells.length) supplements.push({ title: "Magias adicionais", lines: extraSpells });

  // Clear the original calculator scripts and values, including default -5 modifiers.
  for (const object of [pdf.catalog, form.acroForm.dict, ...pages.map((page) => page.node)]) {
    object.delete(PDFName.of("AA"));
  }
  pdf.catalog.delete(PDFName.of("OpenAction"));
  form.acroForm.dict.delete(PDFName.of("CO"));
  for (const field of form.getFields()) {
    for (const dict of [field.acroField.dict, ...field.acroField.getWidgets().map((widget) => widget.dict)]) {
      dict.delete(PDFName.of("AA"));
      dict.delete(PDFName.of("A"));
    }
    const name = field.getName();
    const value = fields[name];
    if (field instanceof PDFCheckBox) {
      if (value === true) field.check();
      else field.uncheck();
    } else if (field instanceof PDFTextField) {
      const content = value === undefined || value === false ? "" : printable(font, String(value));
      const rect = field.acroField.getWidgets().map((widget) => widget.getRectangle())
        .reduce<{ width: number; height: number } | undefined>((smallest, widget) => smallest ? {
          width: Math.min(smallest.width, widget.width),
          height: Math.min(smallest.height, widget.height),
        } : widget, undefined);
      let display = content;
      field.setMaxLength(undefined);
      if (content && rect) {
        const width = rect.width - 4;
        const maxSize = Math.min(13, rect.height - 3);
        const textWidth = font.widthOfTextAtSize(content.replaceAll("\n", " "), 1);
        const size = field.isMultiline() ? 9 : Math.min(maxSize, Math.max(Math.min(8, maxSize), width / textWidth));
        const lines = wrap(font, content, size, width);
        const capacity = field.isMultiline() ? Math.max(1, Math.floor((rect.height - 4) / (size * 1.25))) : 1;
        if (lines.length > capacity) {
          overflow.push(`${name}: ${content}`);
          display = [...lines.slice(0, capacity - 1), field.isMultiline() ? "Ver complemento" : lines[0] ?? ""].join("\n");
        }
        field.setFontSize(size);
      }
      field.setText(display || undefined);
    }
  }

  if (data.portraitUrl) {
    try {
      const response = await fetch(data.portraitUrl);
      if (!response.ok) throw new Error("Retrato indisponível");
      const bitmap = await createImageBitmap(await response.blob());
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 500 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas indisponível");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        form.getButton("Aparência do Personagem").setImage(await pdf.embedPng(canvas.toDataURL()));
      } finally {
        bitmap.close();
      }
    } catch {
      supplements.push({ title: "Aparência", lines: ["Retrato indisponível durante a exportação."] });
    }
  }

  if (overflow.length) supplements.push({ title: "Continuação dos campos da ficha", lines: overflow });
  if (supplements.some(({ lines }) => lines.some(Boolean))) {
    await addSupplementPages(pdf, pages[1]!, font, bold, data.name, supplements, await loadRibbon());
  }

  form.updateFieldAppearances(font);
  return pdf.save({ updateFieldAppearances: false });
}

export async function downloadCharacterPdf(data: CharacterPdfData) {
  const response = await fetch(new URL("./character-form.pdf", import.meta.url));
  if (!response.ok) throw new Error("Não foi possível carregar o formulário da ficha.");
  const bytes = await fillCharacterPdf(await response.arrayBuffer(), data);
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${data.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").trim() || "personagem"}-ficha.pdf`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
