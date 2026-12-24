import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountFailure, failure, french, sentence } from '../src/lib/supabase/failure.ts';

test('les messages de Supabase sortent en français', () => {
	for (const m of ['TypeError: Failed to fetch', 'TypeError: NetworkError when attempting to fetch resource.', 'TypeError: Load failed']) assert.match(french({ message: m, code: '' }), /^pas de connexion/);
	assert.match(french({ message: 'JWT expired', code: 'PGRST303' }), /reconnecte-toi/i);
	assert.match(french({ message: 'new row violates row-level security policy for table "tables"', code: '42501' }), /pas le droit/);
	assert.match(french({ message: 'canceling statement due to statement timeout', code: '57014' }), /serveur ne répond pas/);
	assert.match(french({ message: '<html><head><title>502 Bad Gateway' }), /serveur ne répond pas/);
	assert.match(french({ message: 'insert or update on table "quest_steps" violates foreign key constraint "x"', code: '23503' }), /supprimé/);
	assert.match(french({ message: 'The object exceeded the maximum allowed size' }), /trop lourd/);
});
test('un refus écrit dans nos scripts reste tel quel', () => {
	assert.equal(french({ message: 'Ce brouillon n’est plus partagé avec toi.', code: '42501' }), 'ce brouillon n’est plus partagé avec toi');
});
test('un message inconnu garde son texte, pour pouvoir le signaler', () => {
	assert.equal(french({ message: 'odd thing', code: 'XX000' }), 'erreur du serveur (odd thing)');
	assert.match(french({ message: '' }), /serveur ne répond pas/);
});
test('un script Supabase pas encore lancé est nommé', () => {
	assert.equal(failure({ message: 'x', code: 'PGRST205' }, 'des versions').message, 'le script Supabase des versions n’a pas encore été lancé');
	assert.match(failure({ message: 'TypeError: Failed to fetch' }, 'des versions').message, /^pas de connexion/);
});
test('en phrase', () => {
	assert.equal(sentence('pas de connexion. Réessaie'), 'Pas de connexion. Réessaie.');
	assert.equal(sentence('Déjà une phrase.'), 'Déjà une phrase.');
	assert.equal(sentence(''), '');
});
test('la connexion dit quoi faire', () => {
	assert.match(accountFailure({ message: 'Invalid login credentials', code: 'invalid_credentials' }), /incorrect/);
	assert.match(accountFailure({ message: 'Unable to validate email address: invalid format', code: 'validation_failed' }), /pas valable/);
	assert.equal(accountFailure({ message: 'Password should be at least 8 characters.', code: 'weak_password' }), 'Mot de passe trop court : 8 caractères au moins.');
	assert.match(accountFailure({ message: 'Email address "a@b.fr" cannot be used as it is not authorized', code: 'email_address_not_authorized' }), /ne peut pas encore écrire/);
	assert.match(accountFailure({ message: 'For security purposes, you can only request this after 42 seconds.', code: 'over_email_send_rate_limit' }), /une minute/);
	assert.match(accountFailure({ message: 'email rate limit exceeded', code: 'over_email_send_rate_limit' }), /une heure/);
	assert.match(accountFailure({ message: 'Email link is invalid or has expired', code: 'otp_expired' }), /expiré/);
	assert.equal(accountFailure({ message: 'Failed to fetch' }), 'Pas de connexion. Réessaie quand le réseau revient.');
});
