import { Pipe, PipeTransform } from '@angular/core';

export function articlePlainText(content: string): string {
  const encoded = content
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ');
  const decoder = document.createElement('textarea');
  decoder.innerHTML = encoded;
  return decoder.value.replace(/\s+/g, ' ').trim();
}

export function articleReadingMinutes(content: string): number | null {
  const text = articlePlainText(content);
  return text ? Math.max(1, Math.ceil(text.split(/\s+/).length / 200)) : null;
}
@Pipe({ name: 'readingMinutes' })
export class ReadingMinutesPipe implements PipeTransform {
  transform(content: string): number | null {
    return articleReadingMinutes(content);
  }
}
