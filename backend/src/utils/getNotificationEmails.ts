import User from '../models/User';
import Role from '../models/Role';

export default async function getNotificationEmails(organizationId: any) {
  try {
    const users = await User.find({ organizationId })
      .populate<{ roleId: { name: string } }>({ path: 'roleId', model: Role })
      .select('email roleId');

    const emails = users
      .filter(u => {
        const roleName: string = (u.roleId as any)?.name?.toLowerCase() ?? '';
        // notify all users — if no role assigned, still notify (fail-safe)
        if (!roleName) return true;
        return roleName.includes('admin') ||
               roleName.includes('developer') ||
               roleName.includes('owner') ||
               roleName.includes('devops') ||
               roleName.includes('engineer') ||
               roleName.includes('operations');
      })
      .map(u => u.email as string);
    console.log(`[Email] Recipients for org ${organizationId}:`, emails);
    return emails;
  } catch (err: any) {
    console.error('Failed to get notification emails:', err);
    return [];
  }
}
