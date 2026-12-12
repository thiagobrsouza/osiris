-- CreateTable
CREATE TABLE "on_call_shifts" (
    "id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "notes" VARCHAR(500),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "on_call_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "on_call_shift_members" (
    "shift_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "on_call_shift_members_pkey" PRIMARY KEY ("shift_id","user_id")
);

-- CreateIndex
CREATE INDEX "on_call_shifts_starts_at_ends_at_idx" ON "on_call_shifts"("starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "on_call_shift_members_user_id_idx" ON "on_call_shift_members"("user_id");

-- AddForeignKey
ALTER TABLE "on_call_shifts" ADD CONSTRAINT "on_call_shifts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "on_call_shift_members" ADD CONSTRAINT "on_call_shift_members_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "on_call_shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "on_call_shift_members" ADD CONSTRAINT "on_call_shift_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
