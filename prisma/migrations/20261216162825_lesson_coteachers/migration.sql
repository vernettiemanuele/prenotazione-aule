-- CreateTable
CREATE TABLE "_SeriesCoTeachers" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_SeriesCoTeachers_A_fkey" FOREIGN KEY ("A") REFERENCES "BookingSeries" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_SeriesCoTeachers_B_fkey" FOREIGN KEY ("B") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "_SeriesCoTeachers_AB_unique" ON "_SeriesCoTeachers"("A", "B");

-- CreateIndex
CREATE INDEX "_SeriesCoTeachers_B_index" ON "_SeriesCoTeachers"("B");
