import { Injectable } from '@nestjs/common';
import { type DayNoteDto, fromDateString, type LocalDate, toDateString } from '@notch/shared';
import type { DayNote } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const toDayNoteDto = (note: DayNote): DayNoteDto => ({
  date: toDateString(note.date),
  text: note.text,
});

/** One line per user per day, on any date: notes are not part of the logging window. */
@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Oldest first. */
  async between(userId: string, from: LocalDate, to: LocalDate): Promise<DayNoteDto[]> {
    const notes = await this.prisma.dayNote.findMany({
      where: { userId, date: { gte: fromDateString(from), lte: fromDateString(to) } },
      orderBy: { date: 'asc' },
    });
    return notes.map(toDayNoteDto);
  }

  async put(userId: string, date: LocalDate, text: string): Promise<DayNoteDto> {
    const day = fromDateString(date);
    const note = await this.prisma.dayNote.upsert({
      where: { userId_date: { userId, date: day } },
      create: { userId, date: day, text },
      update: { text },
    });
    return toDayNoteDto(note);
  }

  /** Idempotent: deleting a note that isn't there is fine. */
  async delete(userId: string, date: LocalDate): Promise<void> {
    await this.prisma.dayNote.deleteMany({ where: { userId, date: fromDateString(date) } });
  }
}
