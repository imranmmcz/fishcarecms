# Current work

- Configure the admin's MySQL connection securely on the server, verify real MySQL readiness, and repair the database copy workflow so UUID-based module data is preserved.
- After copying and verifying all 23 supported modules, switch every supported module to MySQL together while preserving current sign-in until MySQL admin sign-in is verified.
- Add the requested `public/.htaccess` SPA refresh rules while preserving the `.builds` deny rule.
- Remove the frontend's Lovable Cloud/Supabase client usage and dependency; route app data, authentication, storage, and admin settings through the FishCare MySQL API, and remove Supabase choices from admin configuration.
- Verify the production build, API URL composition, MySQL-authenticated health checks, admin data saves, admin sign-in where safe credentials are available, and SPA refresh behavior. Record any deployment-only checks that require Hostinger access.
