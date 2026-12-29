-- Levels (adaptive difficulty), weekly reviews and undo are removed. TargetChange stays as the
-- record of manual edits, so past days keep the target and schedule they had.

-- An undone change counted as if it never happened: drop it so history reads the same.
DELETE FROM "TargetChange" WHERE "undoneAt" IS NOT NULL;

-- DropForeignKey
ALTER TABLE "TargetChange" DROP CONSTRAINT "TargetChange_weeklyReviewId_fkey";

-- DropForeignKey
ALTER TABLE "WeeklyReview" DROP CONSTRAINT "WeeklyReview_userId_fkey";

-- DropIndex
DROP INDEX "TargetChange_weeklyReviewId_idx";

-- AlterTable
ALTER TABLE "Habit" DROP COLUMN "adaptiveEnabled",
DROP COLUMN "initialTargetValue",
DROP COLUMN "initialTimesPerWeek",
DROP COLUMN "maxTarget",
DROP COLUMN "minTarget",
DROP COLUMN "stepType",
DROP COLUMN "stepValue";

-- AlterTable
ALTER TABLE "TargetChange" DROP COLUMN "kind",
DROP COLUMN "reason",
DROP COLUMN "undoDeadline",
DROP COLUMN "undoneAt",
DROP COLUMN "weeklyReviewId";

-- DropTable
DROP TABLE "WeeklyReview";

-- DropEnum
DROP TYPE "StepType";

-- DropEnum
DROP TYPE "TargetChangeKind";

