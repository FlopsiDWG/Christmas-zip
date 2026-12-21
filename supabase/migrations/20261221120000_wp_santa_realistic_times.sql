-- Santa Claus: nur die Türchen per Nachtflug (0:01), die der schnellste regelkonforme Weg erlaubt
-- (3 lösen, 2 fliegen, …: 4, 5, 9, 10, 14, 15, 19, 20, 24); alle anderen in Rekordzeit n² · 120 ms.
update public.wp_scores
   set best_ms = case when level in (4, 5, 9, 10, 14, 15, 19, 20, 24) then 1000
                      else (case when level <= 2 then 5 when level <= 8 then 6 when level <= 16 then 7 else 8 end) ^ 2 * 120 end,
       stars = 3
 where player_id = '5a47a000-c1a0-4500-8000-000000002412';
