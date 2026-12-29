import { ec2ParamsOf } from '../../../code-profiles/adapters/ec2';
import { rcProfile } from '../../../code-profiles/registry';

export const EC2_RECOMMENDED = ec2ParamsOf(rcProfile('en-1992-1-1'));
export const EC2_UK = ec2ParamsOf(rcProfile('bs-en-1992-1-1'));
export const EC2_ES = ec2ParamsOf(rcProfile('ce-anejo-19'));
export const EC2_IT = ec2ParamsOf(rcProfile('ntc-2018-concrete'));
