export interface PasswordPolicyCriteria {
  minLength: boolean;
  uppercase: boolean;
  lowercase: boolean;
  number: boolean;
  special: boolean;
  noSpaces: boolean;
}

export interface PasswordPolicyResult {
  score: number;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  criteria: PasswordPolicyCriteria;
}

export function evaluatePasswordPolicy(password: string): PasswordPolicyResult {
  const criteria: PasswordPolicyCriteria = {
    minLength: password.length >= 12,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
    noSpaces: !/\s/.test(password),
  };

  const metCount = Object.values(criteria).filter(Boolean).length;

  let label: PasswordPolicyResult['label'] = 'Weak';
  if (metCount >= 5) label = 'Good';
  if (metCount >= 6) label = 'Strong';
  if (metCount >= 3 && metCount < 5) label = 'Fair';

  return {
    score: metCount,
    label,
    criteria,
  };
}

export function isPasswordPolicySatisfied(password: string): boolean {
  const result = evaluatePasswordPolicy(password);
  return result.score >= 5;
}

