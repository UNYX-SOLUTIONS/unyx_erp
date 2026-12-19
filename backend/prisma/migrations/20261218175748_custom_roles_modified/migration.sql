-- AlterTable
ALTER TABLE "company_custom_roles" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "employees" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "licenses" ALTER COLUMN "updatedAt" DROP DEFAULT;
