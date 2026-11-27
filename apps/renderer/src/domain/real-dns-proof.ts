/**
 * Real DNS lookup proof against a live domain (e.g. appwebino.ir).
 * Uses Node.js dns.promises to demonstrate real network resolution,
 * printing actual DNS records found and the status checker's verdict.
 */
import { checkDomainDns, computeDnsRequirements, validateDomain } from './index.js';

async function runRealDnsProof() {
  const targetDomain = process.argv[2] || 'appwebino.ir';

  console.log('='.repeat(70));
  console.log(`REAL DNS LOOKUP PROOF — Domain: ${targetDomain}`);
  console.log('='.repeat(70));

  // 1. Validation
  const validation = validateDomain(targetDomain);
  console.log('\n[1] Domain Validation:');
  console.log(`    Input:       ${targetDomain}`);
  console.log(`    Normalized:  ${validation.normalized}`);
  console.log(`    Is Apex:     ${validation.isApex}`);
  console.log(`    Host Label:  ${validation.hostLabel}`);

  // 2. DNS Requirements from server configuration (environment)
  const reqs = computeDnsRequirements(targetDomain);
  console.log('\n[2] Required DNS Records (from server configuration):');
  if (!reqs.configured) {
    console.log(`    Status:      ${reqs.message}`);
  } else {
    for (const rec of reqs.records) {
      console.log(`    Type: ${rec.type.padEnd(5)} Host: ${rec.host.padEnd(6)} Target: ${rec.target}`);
    }
  }

  // 3. Real DNS Lookup using Node.js dns.promises
  console.log('\n[3] Performing REAL network DNS lookup via Node.js dns.promises...');
  const checkResult = await checkDomainDns(targetDomain);

  console.log('\n[4] Real DNS Query Results:');
  console.log(`    CNAME Records: [${checkResult.actualDns.cnameRecords.join(', ') || 'none'}]`);
  console.log(`    A Records:     [${checkResult.actualDns.aRecords.join(', ') || 'none'}]`);
  if (checkResult.actualDns.error) {
    console.log(`    Lookup Note:   ${checkResult.actualDns.error}`);
  }

  console.log('\n[5] Checker Verdict:');
  console.log(`    Status:        ${checkResult.status}`);
  console.log(`    Matched:       ${checkResult.matched}`);
  console.log(`    Message:       ${checkResult.message}`);
  console.log(`    Checked At:    ${checkResult.checkedAt}`);
  console.log('='.repeat(70));

  // 6. Explicit Unconfigured Verification
  console.log('\n[6] Explicit Check with Empty Env (Phase 6):');
  const unconfiguredResult = await checkDomainDns(targetDomain, {
    env: { CUSTOM_DOMAIN_CNAME_TARGET: '', CUSTOM_DOMAIN_A_IP: '' },
  });
  console.log(`    Status:        ${unconfiguredResult.status}`);
  console.log(`    Matched:       ${unconfiguredResult.matched}`);
  console.log(`    Message:       ${unconfiguredResult.message}`);
  console.log('='.repeat(70));
}

runRealDnsProof().catch((err) => {
  console.error('Proof run failed:', err);
  process.exit(1);
});
