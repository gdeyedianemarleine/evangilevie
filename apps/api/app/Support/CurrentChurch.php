<?php

namespace App\Support;

/** Contexte d'église de la requête courante (singleton scoped). */
class CurrentChurch
{
    private ?string $id = null;

    private ?string $role = null;

    public function set(string $id, ?string $role): void
    {
        $this->id = $id;
        $this->role = $role;
    }

    public function id(): ?string
    {
        return $this->id;
    }

    public function role(): ?string
    {
        return $this->role;
    }
}
