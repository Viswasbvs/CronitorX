import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const ALL_PERMISSIONS = [
  { action: 'monitor:create',      description: 'Create a monitor',        category: 'monitor'      },
  { action: 'monitor:view',        description: 'View monitors',            category: 'monitor'      },
  { action: 'monitor:edit',        description: 'Edit a monitor',           category: 'monitor'      },
  { action: 'monitor:delete',      description: 'Delete a monitor',         category: 'monitor'      },
  { action: 'rerun:trigger',       description: 'Trigger a job rerun',      category: 'rerun'        },
  { action: 'rerun:view',          description: 'View rerun history',       category: 'rerun'        },
  { action: 'log:view',            description: 'View logs',                category: 'log'          },
  { action: 'log:delete',          description: 'Delete logs',              category: 'log'          },
  { action: 'user:invite',         description: 'Invite a user',            category: 'user'         },
  { action: 'user:view',           description: 'View users',               category: 'user'         },
  { action: 'user:edit',           description: 'Edit user details',        category: 'user'         },
  { action: 'user:delete',         description: 'Remove a user',            category: 'user'         },
  { action: 'apikey:create',       description: 'Create API keys',          category: 'apikey'       },
  { action: 'apikey:view',         description: 'View API keys',            category: 'apikey'       },
  { action: 'apikey:revoke',       description: 'Revoke API keys',          category: 'apikey'       },
  { action: 'org:view',            description: 'View org settings',        category: 'org'          },
  { action: 'org:edit',            description: 'Edit org settings',        category: 'org'          },
  { action: 'org:delete',          description: 'Delete organization',      category: 'org'          },
  { action: 'notification:view',   description: 'View notifications',       category: 'notification' },
  { action: 'notification:manage', description: 'Manage notifications',     category: 'notification' },
];

const ALL_ACTIONS = ALL_PERMISSIONS.map(p => p.action);

const INTERNAL_ROLES: Record<string, string[]> = {
  'Product Manager':   ['monitor:view', 'log:view', 'user:view', 'org:view', 'rerun:view', 'notification:view'],
  'Backend Engineer':  ['monitor:create', 'monitor:view', 'monitor:edit', 'rerun:trigger', 'rerun:view', 'log:view', 'apikey:view'],
  'Frontend Engineer': ['monitor:view', 'log:view', 'rerun:view'],
  'CLI Engineer':      ['monitor:create', 'monitor:view', 'monitor:edit', 'rerun:trigger', 'rerun:view', 'log:view', 'apikey:create', 'apikey:view'],
  'DevOps Engineer':   ALL_ACTIONS,
  'QA Engineer':       ['monitor:view', 'rerun:trigger', 'rerun:view', 'log:view', 'log:delete'],
};

const CLIENT_ROLES: Record<string, string[]> = {
  'Organization Owner': ALL_ACTIONS,
  'DevOps Engineer':    ['monitor:create', 'monitor:view', 'monitor:edit', 'monitor:delete', 'rerun:trigger', 'rerun:view', 'log:view', 'apikey:create', 'apikey:view', 'apikey:revoke'],
  'Backend Developer':  ['monitor:create', 'monitor:view', 'monitor:edit', 'rerun:trigger', 'rerun:view', 'log:view', 'apikey:view'],
  'Data Engineer':      ['monitor:view', 'log:view', 'rerun:view', 'notification:view'],
  'Operations Team':    ['monitor:view', 'rerun:trigger', 'rerun:view', 'log:view', 'notification:view', 'notification:manage'],
};

async function findOrCreate<T extends { id: string }>(
  findFn: () => Promise<T | null>,
  createFn: () => Promise<T>
): Promise<T> {
  const existing = await findFn();
  return existing ?? await createFn();
}

async function main() {
  console.log('🌱 Starting seed...');

  // 1. Permissions
  const permMap: Record<string, string> = {};
  for (const p of ALL_PERMISSIONS) {
    const perm = await findOrCreate(
      () => prisma.permission.findFirst({ where: { action: p.action } }),
      () => prisma.permission.create({ data: p })
    );
    permMap[p.action] = perm.id;
  }
  console.log(`✅ ${ALL_PERMISSIONS.length} permissions ready`);

  // 2. Internal org
  const internalOrg = await findOrCreate(
    () => prisma.organization.findFirst({ where: { slug: 'cronitorx-internal' } }),
    () => prisma.organization.create({
      data: { name: 'CronitorX', slug: 'cronitorx-internal', emailDomain: 'cronitorx.io', orgType: 'internal' }
    })
  );
  console.log(`✅ Internal org: ${internalOrg.name}`);

  // 3. Client demo org
  const clientOrg = await findOrCreate(
    () => prisma.organization.findFirst({ where: { slug: 'demo-client' } }),
    () => prisma.organization.create({
      data: { name: 'Demo Client Org', slug: 'demo-client', emailDomain: 'democlient.com', orgType: 'client' }
    })
  );
  console.log(`✅ Client org: ${clientOrg.name}`);

  // 4. Roles + permissions
  const seedRoles = async (rolesMap: Record<string, string[]>, orgId: string, orgType: string) => {
    for (const [roleName, actions] of Object.entries(rolesMap)) {
      const role = await findOrCreate(
        () => prisma.role.findFirst({ where: { name: roleName, organizationId: orgId } }),
        () => prisma.role.create({ data: { name: roleName, orgType, organizationId: orgId } })
      );

      // assign only missing permissions
      const existing = await prisma.rolePermission.findMany({ where: { roleId: role.id } });
      const existingPermIds = new Set(existing.map(rp => rp.permissionId));

      for (const action of actions) {
        const permId = permMap[action];
        if (permId && !existingPermIds.has(permId)) {
          await prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permId } });
        }
      }
      console.log(`  ↳ [${orgType}] "${roleName}" — ${actions.length} permissions`);
    }
  };

  await seedRoles(INTERNAL_ROLES, internalOrg.id, 'internal');
  await seedRoles(CLIENT_ROLES, clientOrg.id, 'client');

  // 5. Super admin
  const adminRole = await prisma.role.findFirst({ where: { name: 'DevOps Engineer', organizationId: internalOrg.id } });
  const passwordHash = await bcrypt.hash('jenson@2005', 10);

  await findOrCreate(
    () => prisma.user.findFirst({ where: { email: 'arokyajenson@gmail.com' } }),
    () => prisma.user.create({
      data: {
        name: 'Arokya Jenson',
        email: 'arokyajenson@gmail.com',
        passwordHash,
        organizationId: internalOrg.id,
        roleId: adminRole?.id,
        createdAt: new Date(),
      }
    })
  );
  console.log(`✅ Super admin: arokyajenson@gmail.com`);
  console.log('🎉 Seed complete');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
