defmodule StabileoMarketing.ActiveDefinitionTest do
  use StabileoMarketing.ConnCase, async: true

  alias StabileoMarketing.ActiveDefinition
  alias StabileoRepo.SystemSettings

  @default %{min_days: 2, window: 30, weeks: nil, min_weeks: nil, require: nil}

  test "days in a period: defaults for what is absent, refused when it cannot hold" do
    assert ActiveDefinition.parse(%{}) == {:ok, @default}

    assert ActiveDefinition.parse(%{
             "min_days" => "3",
             "window" => "7",
             "require" => "first_save"
           }) ==
             {:ok, %{@default | min_days: 3, window: 7, require: "first_save"}}

    assert ActiveDefinition.parse(%{"require" => "none"}) == {:ok, @default}

    for params <- [
          %{"min_days" => "8", "window" => "7"},
          %{"window" => "400"},
          %{"min_days" => 0},
          %{"require" => "first_login"}
        ] do
      assert {:error, {:validation, %{definition: [_]}}} = ActiveDefinition.parse(params)
    end
  end

  test "a weekly habit: every week unless fewer are asked for, and the window is those weeks" do
    assert ActiveDefinition.parse(%{"weeks" => "4"}) ==
             {:ok, %{min_days: 1, window: 28, weeks: 4, min_weeks: 4, require: nil}}

    assert ActiveDefinition.parse(%{
             "min_days" => 2,
             "weeks" => 6,
             "min_weeks" => 5,
             "window" => 90,
             "require" => "first_analysis"
           }) ==
             {:ok, %{min_days: 2, window: 42, weeks: 6, min_weeks: 5, require: "first_analysis"}}

    for params <- [
          %{"weeks" => 1},
          %{"weeks" => 13},
          %{"min_weeks" => 3}, %{"weeks" => 4, "min_weeks" => 0},
          %{"weeks" => 4, "min_weeks" => 5},
          %{"weeks" => 4, "min_days" => 8}
        ] do
      assert {:error, {:validation, %{definition: [_]}}} = ActiveDefinition.parse(params)
    end
  end

  test "the panel's is the default until one is saved, and again if what is stored cannot be read" do
    assert ActiveDefinition.current() == @default

    assert {:ok, saved} = ActiveDefinition.put(%{"min_days" => 1, "weeks" => 4, "min_weeks" => 3})
    assert saved == %{min_days: 1, window: 28, weeks: 4, min_weeks: 3, require: nil}
    assert ActiveDefinition.current() == saved

    {:ok, _} = SystemSettings.set("active_definition", %{"weeks" => 99})
    assert ActiveDefinition.current() == @default
  end

  test "a request's own definition wins over the panel's, and none of its fields means the panel's" do
    {:ok, saved} = ActiveDefinition.put(%{"min_days" => 5, "window" => 14})

    assert ActiveDefinition.from_request(%{"days" => "7", "window" => ""}) == {:ok, saved}
    assert ActiveDefinition.from_request(%{"min_days" => "3"}) == {:ok, %{@default | min_days: 3}}
    assert {:error, {:validation, _}} = ActiveDefinition.from_request(%{"window" => "0"})
  end
end
