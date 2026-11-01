<?php

namespace App\Support;

/**
 * Vérification d'un JWT Supabase (HS256) sans dépendance externe.
 * Contrôles : structure, algorithme figé HS256 (rejet de `none`), signature en
 * temps constant, expiration, audience et présence de `sub`.
 */
class SupabaseJwt
{
    public static function verify(string $token, string $secret, string $audience = 'authenticated', int $leeway = 30): ?array
    {
        if ($secret === '') {
            return null;
        }
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$h, $p, $s] = $parts;

        $header = json_decode(self::b64($h) ?: '', true);
        if (! is_array($header) || ($header['alg'] ?? null) !== 'HS256') {
            return null;
        }

        $expected = hash_hmac('sha256', "$h.$p", $secret, true);
        $given = self::b64($s);
        if ($given === false || ! hash_equals($expected, $given)) {
            return null;
        }

        $claims = json_decode(self::b64($p) ?: '', true);
        if (! is_array($claims) || empty($claims['sub'])) {
            return null;
        }
        if (! isset($claims['exp']) || (int) $claims['exp'] + $leeway < time()) {
            return null;
        }
        if (($claims['aud'] ?? null) !== $audience) {
            return null;
        }

        return $claims;
    }

    public static function encode(array $claims, string $secret): string
    {
        $h = self::b64e(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $p = self::b64e(json_encode($claims));
        $s = self::b64e(hash_hmac('sha256', "$h.$p", $secret, true));

        return "$h.$p.$s";
    }

    private static function b64(string $v): string|false
    {
        return base64_decode(strtr($v, '-_', '+/'), true);
    }

    private static function b64e(string $v): string
    {
        return rtrim(strtr(base64_encode($v), '+/', '-_'), '=');
    }
}
