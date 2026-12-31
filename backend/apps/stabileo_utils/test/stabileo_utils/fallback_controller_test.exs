defmodule StabileoUtils.FallbackControllerTest do
  use ExUnit.Case, async: true

  import Plug.Conn
  import Plug.Test

  alias StabileoUtils.FallbackController

  defp call(result) do
    conn = :get |> conn("/") |> put_private(:phoenix_format, "json")
    conn = FallbackController.call(conn, result)
    {conn.status, Jason.decode!(conn.resp_body)}
  end

  defmodule Thing do
    use Ecto.Schema

    embedded_schema do
      field(:name, :string)
      field(:password, :string)
    end
  end

  test "not_found is a 404 with its code" do
    assert {404, %{"error" => "not_found", "message" => "Resource not found"}} =
             call({:error, :not_found})
  end

  test "cloud_projects_disabled is a 403 and project_limit_reached a 409, each with its code" do
    assert {403, %{"error" => "cloud_projects_disabled"}} =
             call({:error, :cloud_projects_disabled})

    assert {409, %{"error" => "project_limit_reached"}} = call({:error, :project_limit_reached})
  end

  test "each way a change of OpenRouter's limit can fail has its status, code and a message" do
    expected = %{
      403 => ~w(ai_limit_not_allowed reauthenticate)a,
      409 => ~w(ai_limits_not_configured ai_limit_busy ai_limit_changed ai_limit_wrong_key)a,
      422 => ~w(ai_limit_too_low)a,
      502 => ~w(ai_limit_unread ai_limit_not_made)a
    }

    for {status, codes} <- expected, code <- codes do
      assert {^status, %{"error" => error, "message" => message}} = call({:error, code})
      assert error == to_string(code)
      assert message != ""
    end

    assert {409, %{"error" => "ai_raise_blocked", "details" => %{"reason" => ["no_period"]}}} =
             call({:error, {:ai_raise_blocked, :no_period}})
  end

  test "invalid_credentials is a 401 that does not say which half was wrong" do
    assert {401, %{"error" => "invalid_credentials", "message" => "Invalid email or password"}} =
             call({:error, :invalid_credentials})
  end

  test "assignments_disabled is a 403 and the assignment conflicts are 409s, each with its code" do
    assert {403, %{"error" => "assignments_disabled"}} = call({:error, :assignments_disabled})

    for code <-
          ~w(assignment_limit_reached assignment_started assignment_not_open assignment_closed attempt_closed attempt_submitted stale_revision) do
      assert {409, %{"error" => ^code, "message" => message}} =
               call({:error, String.to_existing_atom(code)})

      assert message != ""
    end
  end

  test "project_conflict is a 409" do
    assert {409, %{"error" => "project_conflict"}} = call({:error, :project_conflict})
  end

  test "account_disabled is a 403" do
    assert {403, %{"error" => "account_disabled"}} = call({:error, :account_disabled})
  end

  test "a changeset is a 422 with interpolated per-field details" do
    changeset =
      %Thing{}
      |> Ecto.Changeset.cast(%{password: "short"}, [:name, :password])
      |> Ecto.Changeset.validate_required([:name])
      |> Ecto.Changeset.validate_length(:password, min: 8)

    assert {422, body} = call({:error, changeset})
    assert body["error"] == "validation_error"
    assert body["message"] == "Validation failed"
    assert body["details"]["name"] == ["can't be blank"]
    assert body["details"]["password"] == ["should be at least 8 character(s)"]
  end

  test "a bare atom is a 400 with a humanized message" do
    assert {400, %{"error" => "session_expired", "message" => "Session expired"}} =
             call({:error, :session_expired})
  end
end
