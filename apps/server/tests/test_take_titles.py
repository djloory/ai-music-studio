from api.routes import music_gen as mg


def test_take_title_numbers_only_when_there_are_several_takes():
    assert mg.take_title("Deep house", 1, 1) == "Deep house"
    assert mg.take_title("Deep house", 1, 4) == "Deep house 1"
    assert mg.take_title("Deep house", 2, 4) == "Deep house 2"


def test_each_finished_take_of_a_request_gets_the_next_number():
    req = mg.GenerateMusicRequest(prompt="deep house, 124 bpm", songs=1, variations=2, queue=1)
    assert [mg._next_take(req) for _ in range(3)] == [1, 2, 3]
    assert mg._next_take(mg.GenerateMusicRequest(prompt="x")) == 1
