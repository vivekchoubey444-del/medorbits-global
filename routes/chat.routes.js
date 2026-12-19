'use strict';

/**
 * MedOrbits Global
 * Routes: chat.routes.js
 * Version: 3.2.2
 *
 * Chat and messaging API routes.
 */

const express = require('express');

function createChatRouter({
  controller,
  authenticate,
  authorize,
} = {}) {
  if (!controller || typeof authenticate !== 'function') {
    throw new TypeError(
      'Chat controller and authentication middleware are required.'
    );
  }

  const router = express.Router();

  const bind = (method) => {
    if (typeof controller[method] !== 'function') {
      throw new TypeError(`Missing chat controller method: ${method}`);
    }

    return controller[method].bind(controller);
  };

  const permission = (name) => {
    if (typeof authorize !== 'function') {
      throw new TypeError('Authorization middleware is required.');
    }

    return authorize(name);
  };

  // Conversations
  router.get('/conversations', authenticate, bind('listConversations'));
  router.post('/conversations', authenticate, bind('createConversation'));

  router.get(
    '/conversations/:conversationId',
    authenticate,
    bind('getConversation')
  );

  router.delete(
    '/conversations/:conversationId',
    authenticate,
    bind('deleteConversation')
  );

  // Messages
  router.get(
    '/conversations/:conversationId/messages',
    authenticate,
    bind('listMessages')
  );

  router.post(
    '/conversations/:conversationId/messages',
    authenticate,
    bind('sendMessage')
  );

  router.patch(
    '/messages/:messageId/read',
    authenticate,
    bind('markMessageRead')
  );

  router.delete(
    '/messages/:messageId',
    authenticate,
    bind('deleteMessage')
  );

  // Administrative moderation
  router.post(
    '/messages/:messageId/moderate',
    authenticate,
    permission('chat:moderate'),
    bind('moderateMessage')
  );

  return router;
}

module.exports = {
  createChatRouter,
};
