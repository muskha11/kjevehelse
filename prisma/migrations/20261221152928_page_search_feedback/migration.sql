-- AlterTable
ALTER TABLE "page" ADD COLUMN     "helpfulNo" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "helpfulYes" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "page_revision" ADD COLUMN     "searchText" TEXT NOT NULL DEFAULT '';
