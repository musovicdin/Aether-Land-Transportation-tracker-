import { AppError } from '../lib/errors.js';
import { Company } from '../models/company.js';

export type CompanyView = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
};

function toView(company: Company): CompanyView {
  return { id: company.id, name: company.name, slug: company.slug, timezone: company.timezone };
}

export async function getCompany(companyId: string): Promise<CompanyView> {
  const company = await Company.findOne({ where: { id: companyId } });
  if (!company) throw new AppError(404, 'Company not found');
  return toView(company);
}

export async function updateCompany(
  companyId: string,
  changes: { name?: string; timezone?: string },
): Promise<CompanyView> {
  const company = await Company.findOne({ where: { id: companyId } });
  if (!company) throw new AppError(404, 'Company not found');

  await company.update({
    ...(changes.name !== undefined ? { name: changes.name.trim() } : {}),
    ...(changes.timezone !== undefined ? { timezone: changes.timezone } : {}),
  });

  return toView(company);
}
