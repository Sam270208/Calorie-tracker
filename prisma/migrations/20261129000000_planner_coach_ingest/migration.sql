-- AlterTable
ALTER TABLE "FoodLogEntry" ADD COLUMN     "eatenAt" TEXT,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'manual';

-- AlterTable
ALTER TABLE "UserSettings" ADD COLUMN     "coachNotes" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "ingestTokenHash" TEXT,
ADD COLUMN     "trainingDays" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "PlannedWorkout" (
    "id" SERIAL NOT NULL,
    "date" TEXT NOT NULL,
    "programDayId" INTEGER,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "note" TEXT NOT NULL DEFAULT '',
    "exercises" JSONB NOT NULL DEFAULT '[]',
    "source" TEXT NOT NULL DEFAULT 'auto',
    "sessionId" INTEGER,

    CONSTRAINT "PlannedWorkout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachReport" (
    "id" SERIAL NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL DEFAULT 'review',
    "headline" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'new',

    CONSTRAINT "CoachReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlannedWorkout_date_idx" ON "PlannedWorkout"("date");

-- AddForeignKey
ALTER TABLE "PlannedWorkout" ADD CONSTRAINT "PlannedWorkout_programDayId_fkey" FOREIGN KEY ("programDayId") REFERENCES "ProgramDay"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Keep Supabase's generated API closed for the new tables too.
ALTER TABLE "PlannedWorkout" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CoachReport" ENABLE ROW LEVEL SECURITY;
