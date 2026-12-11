import { SetMetadata } from '@nestjs/common';

export const PUBLICO = 'aee:publico';
export const Public = () => SetMetadata(PUBLICO, true);
