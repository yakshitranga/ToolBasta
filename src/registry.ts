import { ToolCategory, ToolEntry } from './types';

export const TOOL_CATEGORIES: ToolCategory[] = [
  { id: 'pdf', label: 'PDF', shortLabel: 'PDF', description: 'Merge, compress, split, sign, and edit PDFs', iconName: 'FileText' },
  { id: 'to-pdf', label: 'To PDF', shortLabel: 'To PDF', description: 'Turn Word, PPT, Excel, photos, and notes into PDFs', iconName: 'FilePlus2' },
  { id: 'images', label: 'Images', shortLabel: 'Images', description: 'Resize, compress, Polaroid, collage, passport, and HEIC', iconName: 'Image' },
  { id: 'office', label: 'Word / PPT', shortLabel: 'Word / PPT', description: 'Merge and shrink Word and PowerPoint files', iconName: 'Presentation' },
  { id: 'video', label: 'Video', shortLabel: 'Video', description: 'Convert MOV to MP4, make GIFs, and save frames', iconName: 'Film' },
  { id: 'audio', label: 'Audio', shortLabel: 'Audio', description: 'Record, cut, join, clean, and boost sound', iconName: 'AudioLines' },
  { id: 'smart', label: 'Smart', shortLabel: 'Smart', description: 'Offline OCR, speech, summaries, grammar, and resumes', iconName: 'BrainCircuit' },
  { id: 'daily', label: 'Daily', shortLabel: 'Daily', description: 'QR codes, ZIP, colour picker, passwords, and calculators', iconName: 'Calculator' },
];

/**
 * Most-used everyday tools surfaced first directly on the simplified Home page.
 */
export const ESSENTIAL_TOOL_IDS: string[] = [
  'pdf-merge',
  'pdf-compress',
  'word-to-pdf',
  'ppt-to-pdf',
  'image-to-pdf',
  'heic-to-jpg',
  'image-polaroid',
  'mov-to-mp4',
];

export const TOOL_REGISTRY: ToolEntry[] = [
  // PDF (15) — essentials first
  { id: 'pdf-merge', category: 'pdf', title: 'Merge PDF', summary: 'Combine multiple PDFs into one file.', keywords: ['join', 'combine', 'append'], loader: () => import('./tools/pdf/pdf-merge') },
  { id: 'pdf-compress', category: 'pdf', title: 'Compress PDF', summary: 'Automatically shrink PDF to the smallest crisp size with selectable text.', keywords: ['shrink', 'reduce', 'size', 'kb', 'percent', 'auto'], loader: () => import('./tools/pdf/pdf-compress') },
  { id: 'pdf-split', category: 'pdf', title: 'Split PDF', summary: 'Separate pages into individual PDF files.', keywords: ['cut', 'divide', 'zip'], loader: () => import('./tools/pdf/pdf-split') },
  { id: 'pdf-rotate', category: 'pdf', title: 'Rotate PDF', summary: 'Turn sideways or upside-down PDF pages.', keywords: ['turn', 'flip', '90', '180'], loader: () => import('./tools/pdf/pdf-rotate') },
  { id: 'pdf-reorder', category: 'pdf', title: 'Reorder PDF', summary: 'Rearrange pages into a new order.', keywords: ['sort', 'move', 'arrange'], loader: () => import('./tools/pdf/pdf-reorder') },
  { id: 'pdf-delete', category: 'pdf', title: 'Delete Pages', summary: 'Remove unwanted pages from a PDF.', keywords: ['remove', 'drop'], loader: () => import('./tools/pdf/pdf-delete') },
  { id: 'pdf-extract', category: 'pdf', title: 'Extract Pages', summary: 'Save selected pages as a new PDF.', keywords: ['pick', 'save', 'select'], loader: () => import('./tools/pdf/pdf-extract') },
  { id: 'pdf-esign', category: 'pdf', title: 'E-Sign PDF', summary: 'Draw and place your signature on a PDF.', keywords: ['sign', 'signature'], loader: () => import('./tools/pdf/pdf-esign') },
  { id: 'pdf-fill-forms', category: 'pdf', title: 'Fill Forms', summary: 'Type into fillable PDF fields and save.', keywords: ['form', 'checkbox'], loader: () => import('./tools/pdf/pdf-fill-forms') },
  { id: 'pdf-watermark', category: 'pdf', title: 'Watermark PDF', summary: 'Stamp faint text across every page.', keywords: ['draft', 'confidential', 'stamp'], loader: () => import('./tools/pdf/pdf-watermark') },
  { id: 'pdf-page-numbers', category: 'pdf', title: 'Page Numbers', summary: 'Add clean page numbers to a PDF.', keywords: ['number', 'footer', 'header'], loader: () => import('./tools/pdf/pdf-page-numbers') },
  { id: 'pdf-crop', category: 'pdf', title: 'Crop PDF', summary: 'Trim extra white margins from pages.', keywords: ['trim', 'margin', 'cut'], loader: () => import('./tools/pdf/pdf-crop') },
  { id: 'pdf-redact', category: 'pdf', title: 'Redact PDF', summary: 'Permanently erase private spots from pages.', keywords: ['blackout', 'hide', 'erase', 'privacy'], loader: () => import('./tools/pdf/pdf-redact') },
  { id: 'pdf-compare', category: 'pdf', title: 'Compare PDFs', summary: 'Find text differences between two PDFs.', keywords: ['diff', 'check'], loader: () => import('./tools/pdf/pdf-compare') },
  { id: 'pdf-repair', category: 'pdf', title: 'Repair PDF', summary: 'Rebuild a damaged PDF so it opens.', keywords: ['fix', 'corrupt', 'broken'], loader: () => import('./tools/pdf/pdf-repair') },

  // To PDF (7) — essentials first
  { id: 'word-to-pdf', category: 'to-pdf', title: 'Word to PDF', summary: 'Convert .docx keeping layout, tables, and copyable text.', keywords: ['docx', 'doc'], loader: () => import('./tools/to-pdf/word-to-pdf') },
  { id: 'ppt-to-pdf', category: 'to-pdf', title: 'PPT to PDF', summary: 'Convert .pptx slides keeping designs and copyable text.', keywords: ['pptx', 'powerpoint', 'slides'], loader: () => import('./tools/to-pdf/ppt-to-pdf') },
  { id: 'excel-to-pdf', category: 'to-pdf', title: 'Excel to PDF', summary: 'Turn sheets into crisp PDF tables with copyable text.', keywords: ['xlsx', 'xls', 'csv', 'sheet'], loader: () => import('./tools/to-pdf/excel-to-pdf') },
  { id: 'image-to-pdf', category: 'to-pdf', title: 'JPG / PNG / HEIC to PDF', summary: 'Join photos (including iPhone HEIC) into PDF.', keywords: ['photo', 'picture', 'jpeg', 'webp', 'heic', 'iphone'], loader: () => import('./tools/to-pdf/image-to-pdf') },
  { id: 'text-to-pdf', category: 'to-pdf', title: 'Text to PDF', summary: 'Save typed notes or .txt as PDF.', keywords: ['txt', 'notes', 'plain'], loader: () => import('./tools/to-pdf/text-to-pdf') },
  { id: 'html-to-pdf', category: 'to-pdf', title: 'HTML to PDF', summary: 'Render styled HTML pages into a searchable PDF.', keywords: ['web', 'webpage'], loader: () => import('./tools/to-pdf/html-to-pdf') },
  { id: 'markdown-to-pdf', category: 'to-pdf', title: 'Markdown to PDF', summary: 'Render formatted Markdown into a clean PDF.', keywords: ['md', 'readme'], loader: () => import('./tools/to-pdf/markdown-to-pdf') },

  // Images (14) — essentials first
  { id: 'image-resize', category: 'images', title: 'Resize Image', summary: 'Resize photos by pixels or target KB.', keywords: ['scale', 'size', 'kb', 'dimensions', 'heic'], loader: () => import('./tools/images/image-resize') },
  { id: 'image-compress', category: 'images', title: 'Compress Image', summary: 'Make JPG, PNG, or WEBP files smaller.', keywords: ['shrink', 'jpg', 'webp', 'heic'], loader: () => import('./tools/images/image-compress') },
  { id: 'heic-to-jpg', category: 'images', title: 'iPhone HEIC to JPG / PNG', summary: 'Turn single or batch iPhone HEIC photos into JPG or PNG.', keywords: ['iphone', 'heic', 'heif', 'jpg', 'jpeg', 'png', 'photo', 'apple', 'batch'], loader: () => import('./tools/images/heic-to-jpg') },
  { id: 'image-convert', category: 'images', title: 'Convert Format', summary: 'Convert JPG, PNG, WEBP, SVG, and HEIC.', keywords: ['heic', 'heif', 'iphone', 'svg', 'webp', 'png', 'jpg'], loader: () => import('./tools/images/image-convert') },
  { id: 'image-crop', category: 'images', title: 'Crop Image', summary: 'Trim a photo to your exact area.', keywords: ['cut', 'trim', 'heic'], loader: () => import('./tools/images/image-crop') },
  { id: 'image-rotate', category: 'images', title: 'Rotate & Flip', summary: 'Turn or mirror photos in one click.', keywords: ['turn', 'mirror', '90', 'heic'], loader: () => import('./tools/images/image-rotate') },
  { id: 'image-polaroid', category: 'images', title: 'Polaroid', summary: 'Single photo sized to fit, or 4 photos per A4 page in Polaroid frames with optional text.', keywords: ['polaroid', 'a4', 'single', 'print', 'frame', 'caption', 'text', 'memories', '4', 'heic'], loader: () => import('./tools/images/image-polaroid') },
  { id: 'image-collage', category: 'images', title: 'Photo Collage', summary: 'Arrange several photos onto A4, Letter, or square sheets.', keywords: ['grid', 'join', 'combine', 'a4', 'letter', 'print', 'heic'], loader: () => import('./tools/images/image-collage') },
  { id: 'image-passport', category: 'images', title: 'Passport Photo', summary: 'Create print-ready passport or visa photo sheets.', keywords: ['visa', 'id', 'print', '35x45', 'heic'], loader: () => import('./tools/images/image-passport') },
  { id: 'image-signature', category: 'images', title: 'Signature Resize', summary: 'Clean and size signatures for online forms.', keywords: ['exam', 'form', 'kb', 'sign', 'heic'], loader: () => import('./tools/images/image-signature') },
  { id: 'image-watermark', category: 'images', title: 'Watermark Image', summary: 'Add protective text across your photos.', keywords: ['copyright', 'logo', 'stamp', 'heic'], loader: () => import('./tools/images/image-watermark') },
  { id: 'image-strip-meta', category: 'images', title: 'Remove Metadata', summary: 'Strip GPS location and camera details.', keywords: ['exif', 'gps', 'privacy', 'heic'], loader: () => import('./tools/images/image-strip-meta') },
  { id: 'image-upscale', category: 'images', title: 'Upscale Image', summary: 'Enlarge and lightly sharpen small pictures.', keywords: ['enlarge', 'sharpen', 'hd', 'heic'], loader: () => import('./tools/images/image-upscale') },
  { id: 'image-meme', category: 'images', title: 'Meme Maker', summary: 'Add classic top and bottom captions.', keywords: ['funny', 'caption', 'text', 'heic'], loader: () => import('./tools/images/image-meme') },

  // Word / PPT (3 — lossless OpenXML operations)
  { id: 'word-merge', category: 'office', title: 'Merge Word', summary: 'Join .docx files keeping fonts, images, and tables.', keywords: ['combine', 'join', 'docx', 'word'], loader: () => import('./tools/office/word-merge') },
  { id: 'ppt-merge', category: 'office', title: 'Merge PPT', summary: 'Combine .pptx decks keeping themes and slide designs.', keywords: ['combine', 'join', 'pptx', 'powerpoint', 'slides'], loader: () => import('./tools/office/ppt-merge') },
  { id: 'office-compress', category: 'office', title: 'Compress Word & PPT', summary: 'Shrink .docx and .pptx by compressing photos.', keywords: ['reduce', 'size', 'docx', 'pptx'], loader: () => import('./tools/office/office-compress') },

  // Video (3)
  { id: 'mov-to-mp4', category: 'video', title: 'MOV to MP4', summary: 'Convert iPhone MOV, MKV, AVI, or WEBM clips into MP4.', keywords: ['mov', 'mp4', 'iphone', 'video', 'convert', 'mkv', 'avi', 'webm', 'ffmpeg'], loader: () => import('./tools/video/mov-to-mp4') },
  { id: 'video-to-gif', category: 'video', title: 'Video to GIF', summary: 'Turn a short video clip into a GIF.', keywords: ['gif', 'clip', 'mp4', 'webm'], loader: () => import('./tools/video/video-to-gif') },
  { id: 'video-frames', category: 'video', title: 'Extract Frames', summary: 'Save crisp still images from a video.', keywords: ['png', 'screenshot', 'still'], loader: () => import('./tools/video/video-frames') },

  // Audio (5) — essentials first
  { id: 'audio-recorder', category: 'audio', title: 'Voice Recorder', summary: 'Record sound right from your microphone.', keywords: ['mic', 'record', 'voice'], loader: () => import('./tools/audio/audio-recorder') },
  { id: 'audio-cut', category: 'audio', title: 'Cut Audio', summary: 'Trim the start and end of audio.', keywords: ['trim', 'mp3', 'wav'], loader: () => import('./tools/audio/audio-cut') },
  { id: 'audio-merge', category: 'audio', title: 'Merge Audio', summary: 'Join two or more sound clips together.', keywords: ['join', 'combine', 'wav'], loader: () => import('./tools/audio/audio-merge') },
  { id: 'audio-denoise', category: 'audio', title: 'Noise Removal', summary: 'Reduce hum and hiss in voice recordings.', keywords: ['clean', 'filter', 'voice'], loader: () => import('./tools/audio/audio-denoise') },
  { id: 'audio-volume', category: 'audio', title: 'Volume Boost', summary: 'Make quiet audio louder or softer.', keywords: ['loud', 'gain', 'amplify'], loader: () => import('./tools/audio/audio-volume') },

  // Smart (6) — essentials first
  { id: 'smart-ocr', category: 'smart', title: 'OCR', summary: 'Read printed text out of photos offline.', keywords: ['scan', 'image to text', 'hindi', 'heic'], loader: () => import('./tools/smart/smart-ocr') },
  { id: 'smart-stt', category: 'smart', title: 'Speech to Text', summary: 'Turn spoken words into typed text.', keywords: ['mic', 'voice', 'transcribe'], loader: () => import('./tools/smart/smart-stt') },
  { id: 'smart-tts', category: 'smart', title: 'Text to Speech', summary: 'Have your device read text aloud.', keywords: ['voice', 'speak', 'read'], loader: () => import('./tools/smart/smart-tts') },
  { id: 'smart-summarize', category: 'smart', title: 'Summarize', summary: 'Pull key sentences from long text.', keywords: ['short', 'notes', 'tldr'], loader: () => import('./tools/smart/smart-summarize') },
  { id: 'smart-grammar', category: 'smart', title: 'Grammar Check', summary: 'Catch common typos and spacing mistakes.', keywords: ['spell', 'proofread', 'writing'], loader: () => import('./tools/smart/smart-grammar') },
  { id: 'smart-resume', category: 'smart', title: 'Resume Builder', summary: 'Build a clean printable PDF resume.', keywords: ['cv', 'job', 'pdf'], loader: () => import('./tools/smart/smart-resume') },

  // Daily (18) — essentials first
  { id: 'daily-qr-make', category: 'daily', title: 'QR Maker', summary: 'Generate scannable QR codes as PNG.', keywords: ['qrcode', 'link', 'share'], loader: () => import('./tools/daily/daily-qr-make') },
  { id: 'daily-qr-scan', category: 'daily', title: 'QR Scanner', summary: 'Decode QR codes from any photo.', keywords: ['decode', 'read', 'qrcode', 'heic'], loader: () => import('./tools/daily/daily-qr-scan') },
  { id: 'data-zip', category: 'daily', title: 'ZIP / Unzip', summary: 'Pack or unpack ZIP archives locally.', keywords: ['archive', 'compress', 'extract', 'zip', 'unzip'], loader: () => import('./tools/data/data-zip') },
  { id: 'data-color-picker', category: 'daily', title: 'Colour Picker', summary: 'Pick HEX and RGB colours from photos.', keywords: ['color', 'colour', 'eyedropper', 'hex', 'rgb', 'heic'], loader: () => import('./tools/data/data-color-picker') },
  { id: 'daily-password', category: 'daily', title: 'Password Generator', summary: 'Create strong random passwords offline.', keywords: ['security', 'random', 'pass'], loader: () => import('./tools/daily/daily-password') },
  { id: 'daily-word-count', category: 'daily', title: 'Word Counter', summary: 'Count words, characters, and reading time.', keywords: ['character', 'essay', 'length'], loader: () => import('./tools/daily/daily-word-count') },
  { id: 'daily-age', category: 'daily', title: 'Age Calculator', summary: 'Find exact age in years, months, and days.', keywords: ['birthday', 'dob', 'years'], loader: () => import('./tools/daily/daily-age') },
  { id: 'daily-emi', category: 'daily', title: 'EMI Calculator', summary: 'Estimate monthly loan payments and interest.', keywords: ['loan', 'mortgage', 'bank'], loader: () => import('./tools/daily/daily-emi') },
  { id: 'daily-gst', category: 'daily', title: 'GST Calculator', summary: 'Add or remove GST tax amounts.', keywords: ['tax', 'cgst', 'sgst', 'india'], loader: () => import('./tools/daily/daily-gst') },
  { id: 'daily-percentage', category: 'daily', title: 'Percentage', summary: 'Work out percentages, discounts, and changes.', keywords: ['percent', 'discount', 'math'], loader: () => import('./tools/daily/daily-percentage') },
  { id: 'daily-cgpa', category: 'daily', title: 'CGPA Calculator', summary: 'Calculate weighted grade point averages.', keywords: ['grade', 'gpa', 'school', 'college'], loader: () => import('./tools/daily/daily-cgpa') },
  { id: 'daily-unit', category: 'daily', title: 'Unit Converter', summary: 'Convert length, weight, and temperature.', keywords: ['meters', 'kg', 'miles', 'celsius'], loader: () => import('./tools/daily/daily-unit') },
  { id: 'daily-currency', category: 'daily', title: 'Currency Converter', summary: 'Convert money using your own exchange rate.', keywords: ['money', 'usd', 'inr', 'eur'], loader: () => import('./tools/daily/daily-currency') },
  { id: 'daily-timezone', category: 'daily', title: 'Time Zone Converter', summary: 'Compare local times across world cities.', keywords: ['clock', 'ist', 'est', 'utc'], loader: () => import('./tools/daily/daily-timezone') },
  { id: 'daily-case', category: 'daily', title: 'Case Converter', summary: 'Switch text between upper, lower, and title case.', keywords: ['capitalize', 'text'], loader: () => import('./tools/daily/daily-case') },
  { id: 'daily-barcode', category: 'daily', title: 'Barcode Maker', summary: 'Create printable product barcodes.', keywords: ['ean', 'upc', 'label'], loader: () => import('./tools/daily/daily-barcode') },
  { id: 'daily-timer', category: 'daily', title: 'Timer', summary: 'Simple countdown timer and stopwatch.', keywords: ['alarm', 'stopwatch', 'focus'], loader: () => import('./tools/daily/daily-timer') },
  { id: 'daily-screen-record', category: 'daily', title: 'Screen Recorder', summary: 'Record your screen directly in the browser.', keywords: ['capture', 'video', 'demo'], loader: () => import('./tools/daily/daily-screen-record') },
];

export function getToolById(id: string): ToolEntry | undefined {
  return TOOL_REGISTRY.find((t) => t.id === id);
}

export function getEssentialTools(): ToolEntry[] {
  return ESSENTIAL_TOOL_IDS.map((id) => getToolById(id)).filter((t): t is ToolEntry => Boolean(t));
}

export function getToolsByCategory(cat: string): ToolEntry[] {
  return TOOL_REGISTRY.filter((t) => t.category === cat);
}

export function searchTools(query: string): ToolEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  return TOOL_REGISTRY.filter((tool) => {
    const haystack = `${tool.title} ${tool.summary} ${tool.category} ${tool.keywords.join(' ')}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
