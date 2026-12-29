/** Whether anyone can buy now, asked of the server: the offer is published before sales open. No answer is no. */
export async function offerOnSale(): Promise<boolean> {
  if (!(__PUBLIC_FEATURES__ as { billing?: boolean }).billing) return false;
  try {
    const { billingApi } = await import('../api/billing');
    return (await billingApi.config()).on_sale === true;
  } catch {
    return false;
  }
}
