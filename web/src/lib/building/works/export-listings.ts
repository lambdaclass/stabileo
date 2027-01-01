import { loadXlsxModule } from '../../export/excel';
import { saveFile } from '../../export/save-file';
import type { Listing } from '../../listings/listing';
import { listingsWorkbook } from '../../listings/listing-xlsx';
import { sheetsToPdf } from '../../sheets/to-pdf';
import { pdfPages } from './listings';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function saveListings(name: string, listings: readonly Listing[], format: 'pdf' | 'xlsx', o: { title: string; project: string; locale: string }): Promise<void> {
  if (format === 'pdf') { const bytes = await sheetsToPdf(pdfPages(listings, o.locale, o.project), o.title); saveFile(`${name}.pdf`, () => new Blob([bytes as BlobPart], { type: 'application/pdf' })); return; }
  const X = await loadXlsxModule();
  if (X) { const bytes = listingsWorkbook(X, listings, o.locale); saveFile(`${name}.xlsx`, () => new Blob([bytes as BlobPart], { type: XLSX })); }
}
