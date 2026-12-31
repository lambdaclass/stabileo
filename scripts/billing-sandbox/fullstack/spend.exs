# Takes test credits from an account as finished AI work would: mix run spend.exs <email> <credits>
[email, credits] = System.argv()
:dev = Mix.env()
account = StabileoRepo.Repo.get_by!(StabileoRepo.Schemas.Account, email: email)
{:ok, _} = StabileoBilling.Simulator.consume(account, String.to_integer(credits))
