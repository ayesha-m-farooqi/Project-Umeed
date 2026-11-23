users(id, name, phone, language, created_at)
disabilities(id, user_id, type, notes)
contacts(id, user_id, name, phone, relation, priority)
hospitals(id, name, phone, lat, lng, city)
user_hospitals(user_id, hospital_id, registered_at)
alerts(id, user_id, type, lat, lng, status, created_at)
assistant_logs(id, user_id, mode, input, output, created_at)
courses(id, title, category, language, is_free)
lessons(id, course_id, title, content, audio_url, order_no)
progress(user_id, lesson_id, completed_at)



