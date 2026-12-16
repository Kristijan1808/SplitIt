-- Moje valute: popis valuta koje korisnik želi na vrhu odabira. Prazan popis = sve kao do sada.
ALTER TABLE "users" ADD COLUMN "preferredCurrencies" TEXT[] DEFAULT ARRAY[]::TEXT[];
