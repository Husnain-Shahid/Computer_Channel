'use client';

import { useParams } from 'next/navigation';
import { SaleEventWizard } from '@/components/admin/SaleEventWizard';

export default function EditSalePage() {
  const { id } = useParams<{ id: string }>();
  return <SaleEventWizard saleId={id} />;
}
