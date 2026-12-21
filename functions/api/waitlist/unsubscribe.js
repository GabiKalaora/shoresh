import { handleAction } from '../../_lib/waitlist.js';

export const onRequest = context => handleAction(context, 'unsubscribe');
