const { config, getAdminSeedConfig } = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { validatePasswordStrength } = require('../utils/password');
const User = require('../models/User');

async function seedAdmin() {
  const force = process.argv.includes('--force');
  const adminConfig = getAdminSeedConfig();

  const passwordErr = validatePasswordStrength(adminConfig.password);
  if (passwordErr) {
    throw new Error(`Invalid ADMIN_PASSWORD: ${passwordErr}`);
  }

  await connectDB(config.mongodbUri);

  try {
    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin && !force) {
      console.error(
        `Refusing to seed: an admin account already exists (${existingAdmin.email}). Re-run with --force to override.`
      );
      process.exitCode = 1;
      return;
    }

    const existingByEmail = await User.findOne({ email: adminConfig.email });
    if (existingByEmail) {
      if (!force) {
        console.error(
          `Refusing to seed: user with email ${adminConfig.email} already exists. Re-run with --force to override.`
        );
        process.exitCode = 1;
        return;
      }

      existingByEmail.name = adminConfig.name;
      existingByEmail.password = adminConfig.password;
      existingByEmail.role = 'admin';
      existingByEmail.isActive = true;
      existingByEmail.failedLoginAttempts = 0;
      existingByEmail.lockUntil = null;
      await existingByEmail.save();
      console.log(`Admin account updated successfully (${existingByEmail.email}).`);
      return;
    }

    const created = await User.create({
      name: adminConfig.name,
      email: adminConfig.email,
      password: adminConfig.password,
      role: 'admin',
      isActive: true
    });
    console.log(`Initial admin account seeded successfully (${created.email}).`);
  } finally {
    await disconnectDB();
  }
}

seedAdmin().catch((err) => {
  console.error('Admin seed failed:', err.message);
  process.exit(1);
});

