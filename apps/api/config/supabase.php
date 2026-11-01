<?php

return [
    /*
    | Passerelle Évangile Connect : Supabase reste la SEULE source de vérité
    | (Auth, PostgreSQL, RLS). Cette API ne duplique aucun schéma.
    */
    'url' => env('SUPABASE_URL'),

    // Secret JWT du projet (Settings > API > JWT Secret). Jamais exposé au client.
    'jwt_secret' => env('SUPABASE_JWT_SECRET'),

    'jwt_audience' => env('SUPABASE_JWT_AUDIENCE', 'authenticated'),

    // Tolérance d'horloge (secondes).
    'jwt_leeway' => (int) env('SUPABASE_JWT_LEEWAY', 30),
];
