import { Module } from '@nestjs/common';
import { NotesModule } from '../notes/notes.module.js';
import { CalendarController } from './calendar.controller.js';
import { CalendarService } from './calendar.service.js';

@Module({
  imports: [NotesModule],
  controllers: [CalendarController],
  providers: [CalendarService],
})
export class CalendarModule {}
