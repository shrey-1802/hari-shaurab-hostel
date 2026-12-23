import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useStudents } from '../../context/StudentContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
  SonOfAmbrishField,
  YearAndCgpaFields,
  DoesPujaField,
  FoodPreferenceField,
} from '../../components/students/StudentExtraFormFields';
import { FLOORS } from '../../utils/constants';
import { compressImageFile } from '../../utils/helpers';
import { getRoomsForScope, formatRoomRangeLabel } from '../../utils/roomConfig';
import {
  parseSemesterCgpas,
  parseAmbrishBoolean,
  parsePujaBoolean,
  splitFullName,
  composeFullName,
  cleanSemesterCgpasForYear,
  validateSemesterCgpas,
  formatSemesterResultSummary,
} from '../../utils/academicHelpers';
import { ArrowLeft, Edit3, Upload, Users, Building2, GraduationCap, Phone } from 'lucide-react';

export const EditStudent = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { students, updateStudent, getRoomOccupancy, canAccessStudent, isRoomInScope } = useStudents();
  const { user, isMainLeader } = useAuth();
  const { showToast } = useNotifications();

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState(null);

  const roomStart = user?.room_start;
  const roomEnd = user?.room_end;

  useEffect(() => {
    const student = students.find((s) => s.id === id);
    if (student) {
      const split = splitFullName(student.full_name || '');
      setFormData({
        ...student,
        first_name: student.first_name || split.first_name || '',
        middle_name: student.middle_name ?? split.middle_name ?? '',
        last_name: student.last_name || split.last_name || '',
        dob: student.dob || student.date_of_birth || '',
        is_son_of_ambrish: parseAmbrishBoolean(student.is_son_of_ambrish),
        does_puja: parsePujaBoolean(student.does_puja),
        liked_food: student.liked_food || '',
        disliked_food: student.disliked_food || '',
        study_year: student.study_year ? Number(student.study_year) : '',
        semester_cgpas: parseSemesterCgpas(student.semester_cgpas),
      });
    }
  }, [id, students]);

  if (!formData) {
    return (
      <Card className="text-center py-16">
        <h3 className="text-lg font-bold text-[#4A4A4A]">Loading Student Record...</h3>
      </Card>
    );
  }

  // Access control guard for Wing Leaders
  if (!isMainLeader && !canAccessStudent(formData)) {
    return (
      <Card className="text-center py-16 max-w-lg mx-auto">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3">
          <Building2 className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-[#4A4A4A]">Access Restricted</h3>
        <p className="text-xs text-gray-500 mt-2 mb-4">
          You only have permission to manage students allocated to Floor {user?.assigned_floor || 4} in rooms {user?.room_start}–{user?.room_end}.
        </p>
        <Link to="/students">
          <Button variant="primary" size="md">
            Return to Directory
          </Button>
        </Link>
      </Card>
    );
  }

  // Calculate available room numbers for the active floor (incl. 4000/6000 cap 6)
  const floorRoomList = () => {
    const floor = Number(formData.floor_number);
    const rooms = !isMainLeader && roomStart && roomEnd
      ? getRoomsForScope(floor, roomStart, roomEnd)
      : getRoomsForScope(floor);

    return rooms.map((roomStr) => {
      const occ = getRoomOccupancy(floor, roomStr, formData.id);
      return {
        roomNumber: roomStr,
        ...occ,
      };
    });
  };

  const selectedRoomOccupancy = getRoomOccupancy(formData.floor_number, formData.room_number, formData.id);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'floor_number') {
      const nextFloor = Number(value);
      const rooms = getRoomsForScope(nextFloor);
      setFormData((prev) => ({
        ...prev,
        floor_number: nextFloor,
        room_number: rooms.includes(String(prev.room_number)) ? prev.room_number : '',
      }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleAmbrishChange = (val) => {
    setFormData((prev) => ({ ...prev, is_son_of_ambrish: val }));
  };

  const handleStudyYearChange = (yearVal) => {
    setFormData((prev) => ({ ...prev, study_year: yearVal }));
  };

  const handleCgpaChange = (semKey, value) => {
    setFormData((prev) => ({
      ...prev,
      semester_cgpas: {
        ...prev.semester_cgpas,
        [semKey]: value,
      },
    }));
  };

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file);
        setFormData((prev) => ({ ...prev, profile_image_url: compressed }));
      } catch {
        // Ignore unreadable image
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // 1. Validate wing leader room range (incl. 4000/6000)
    if (!isMainLeader && roomStart && roomEnd) {
      if (!isRoomInScope(formData.room_number, roomStart, roomEnd, formData.floor_number)) {
        showToast(`Access denied: You are assigned to rooms ${formatRoomRangeLabel(formData.floor_number, roomStart, roomEnd)} only.`, 'error');
        return;
      }
    }

    // 2. Validate room capacity (6 for 4000/6000, 2 otherwise; excluding this student)
    const occ = getRoomOccupancy(formData.floor_number, formData.room_number, formData.id);
    if (occ.isFull) {
      showToast(
        `Room ${formData.room_number} is already at full capacity (${occ.capacity}/${occ.capacity} students allocated). Please select another room.`,
        'error'
      );
      return;
    }

    // 3. Validate semester CGPAs if entered
    const cgpaErr = validateSemesterCgpas(formData.study_year, formData.semester_cgpas);
    if (cgpaErr) {
      showToast(cgpaErr, 'error');
      return;
    }

    setLoading(true);
    try {
      const cleanedCgpas = cleanSemesterCgpasForYear(formData.study_year, formData.semester_cgpas);
      const summaryResult = formatSemesterResultSummary(
        formData.study_year,
        cleanedCgpas,
        formData.semester_result
      );

      const composedName = composeFullName(
        formData.first_name,
        formData.middle_name,
        formData.last_name
      ) || formData.full_name;

      const submitData = {
        ...formData,
        full_name: composedName,
        first_name: (formData.first_name || '').trim(),
        middle_name: (formData.middle_name || '').trim(),
        last_name: (formData.last_name || '').trim(),
        is_son_of_ambrish:
          typeof formData.is_son_of_ambrish === 'boolean' ? formData.is_son_of_ambrish : false,
        does_puja: typeof formData.does_puja === 'boolean' ? formData.does_puja : null,
        liked_food: formData.liked_food || '',
        disliked_food: formData.disliked_food || '',
        study_year: formData.study_year ? Number(formData.study_year) : null,
        semester_cgpas: cleanedCgpas,
        semester_result: summaryResult,
        date_of_birth: formData.dob,
      };
      await updateStudent(formData.id, submitData);
      showToast(`${composedName}'s profile updated!`, 'success');
      navigate(`/student/${formData.id}`);
    } catch (err) {
      showToast(err.message || 'Error saving changes', 'error');
    } finally {
      setLoading(false);
    }
  };

  const roomsList = floorRoomList();

  return (
    <div className="space-y-4 sm:space-y-6 max-w-4xl mx-auto w-full min-w-0">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          to={`/student/${id}`}
          className="inline-flex items-center gap-2 text-xs font-bold text-gray-500 hover:text-gold-600 transition-colors bg-white px-3.5 py-2.5 rounded-xl border border-gray-200 shadow-soft-sm"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          Cancel & Return
        </Link>
        <span className="text-[11px] sm:text-xs font-bold text-gold-600 bg-gold-50 px-3 py-1.5 rounded-full border border-gold-200">
          Edit Mode (Cap: 2 • 4000/6000: 6)
        </span>
      </div>

      <Card>
        <div className="flex items-start sm:items-center gap-3 pb-4 mb-5 sm:mb-6 border-b border-gray-100">
          <div className="w-10 h-10 rounded-2xl bg-gold-50 text-gold-600 flex items-center justify-center shrink-0">
            <Edit3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#4A4A4A]">Edit Student Record</h2>
            <p className="text-xs text-gray-500">Update contact, room allocation, or academic information</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
          {/* Photo */}
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-left">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full p-1 bg-gradient-to-tr from-gold-400 to-amber-300 shadow-soft-sm shrink-0">
              <img
                src={formData.profile_image_url}
                alt="Profile Preview"
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <div className="space-y-2 w-full sm:w-auto">
              <h4 className="text-sm font-bold text-[#4A4A4A]">Change Profile Picture</h4>
              <label className="inline-flex items-center justify-center gap-2 text-xs font-bold bg-white text-gold-700 px-4 py-2.5 rounded-xl border border-gold-300 hover:bg-gold-50 cursor-pointer shadow-soft-sm w-full sm:w-auto">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Upload New Photo</span>
                <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
              </label>
            </div>
          </div>

          {/* Section 1 */}
          <section className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gold-700 flex items-center gap-2 border-b border-gray-100 pb-2">
              <Users className="w-4 h-4 shrink-0" /> 1. Personal & Contact Details
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <Input
                label="First Name *"
                name="first_name"
                value={formData.first_name}
                onChange={handleChange}
                placeholder="Enter first name"
                required
              />
              <Input
                label="Middle Name"
                name="middle_name"
                value={formData.middle_name}
                onChange={handleChange}
                placeholder="Enter middle name"
              />
              <Input
                label="Last Name *"
                name="last_name"
                value={formData.last_name}
                onChange={handleChange}
                placeholder="Enter last name"
                required
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Date of Birth *"
                name="dob"
                type="date"
                value={formData.dob}
                onChange={handleChange}
                required
              />
              <Input
                label="Student Mobile *"
                name="student_mobile"
                type="tel"
                inputMode="tel"
                value={formData.student_mobile}
                onChange={handleChange}
                required
              />
              <div className="md:col-span-2">
                <Input
                  label="WhatsApp Number"
                  name="whatsapp_number"
                  type="tel"
                  inputMode="tel"
                  value={formData.whatsapp_number || ''}
                  onChange={handleChange}
                />
              </div>

              {/* Son of Ambrish? */}
              <div className="pt-1">
                <SonOfAmbrishField
                  value={formData.is_son_of_ambrish}
                  onChange={handleAmbrishChange}
                  theme="light"
                />
              </div>

              {/* Do you perform Puja? */}
              <div className="pt-1">
                <DoesPujaField
                  value={formData.does_puja}
                  onChange={(val) => setFormData((prev) => ({ ...prev, does_puja: val }))}
                  theme="light"
                />
              </div>

              {/* Food Preferences */}
              <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <FoodPreferenceField
                  label="Food You Like"
                  value={formData.liked_food}
                  onChange={(val) => setFormData((prev) => ({ ...prev, liked_food: val }))}
                  placeholder="Type favorite food and tap Add"
                  variant="like"
                  theme="light"
                />
                <FoodPreferenceField
                  label="Food You Don't Like"
                  value={formData.disliked_food}
                  onChange={(val) => setFormData((prev) => ({ ...prev, disliked_food: val }))}
                  placeholder="Type disliked food and tap Add"
                  variant="dislike"
                  theme="light"
                />
              </div>
            </div>
          </section>

          {/* Section 2 */}
          <section className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gold-700 flex items-center gap-2 border-b border-gray-100 pb-2">
              <Building2 className="w-4 h-4 shrink-0" /> 2. Room &amp; Floor Allocation (2/Room • 6 for 4000/6000)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] uppercase tracking-wider mb-2">
                  Floor Number *
                </label>
                <select
                  name="floor_number"
                  value={formData.floor_number}
                  onChange={handleChange}
                  disabled={!isMainLeader}
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 bg-white border border-[#DADADA] rounded-[14px] text-base sm:text-sm text-[#4A4A4A] focus:outline-none focus:border-gold-500 font-semibold disabled:bg-gray-100"
                >
                  {FLOORS.map((f) => (
                    <option key={f} value={f}>
                      Floor {f} Wing
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A4A4A] uppercase tracking-wider mb-2">
                  Select Room (Occupancy Status) *
                </label>
                <select
                  name="room_number"
                  value={formData.room_number}
                  onChange={handleChange}
                  required
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 bg-white border border-[#DADADA] rounded-[14px] text-base sm:text-sm text-[#4A4A4A] focus:outline-none focus:border-gold-500 focus:ring-4 focus:ring-gold-100 font-medium"
                >
                  <option value="">-- Choose Assigned Room --</option>
                  {roomsList.map((r) => (
                    <option
                      key={r.roomNumber}
                      value={r.roomNumber}
                      disabled={r.isFull}
                      className={r.isFull ? 'text-gray-400 bg-gray-100' : 'text-gray-800'}
                    >
                      Room {r.roomNumber} — {r.occupied}/{r.capacity} {r.isFull ? `(FULL - ${r.capacity}/${r.capacity})` : `(${r.availableSlots} ${r.availableSlots === 1 ? 'slot' : 'slots'} available)`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Room Occupancy Indicator Banner */}
            {selectedRoomOccupancy && (
              <div
                className={`p-3.5 rounded-2xl text-xs font-medium border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${selectedRoomOccupancy.isFull
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : selectedRoomOccupancy.count === 1
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-green-50 border-green-200 text-green-800'
                  }`}
              >
                <div className="min-w-0">
                  <span className="font-bold">
                    Room {formData.room_number} Status:{' '}
                  </span>
                  {selectedRoomOccupancy.isFull ? (
                    <span>FULL ({selectedRoomOccupancy.capacity} of {selectedRoomOccupancy.capacity} other students already allocated).</span>
                  ) : selectedRoomOccupancy.count > 0 ? (
                    <span>
                      {selectedRoomOccupancy.count} other {selectedRoomOccupancy.count === 1 ? 'student' : 'students'} allocated. Roommate(s):{' '}
                      <strong>{selectedRoomOccupancy.students.map((st) => st.full_name).join(', ')}</strong>
                    </span>
                  ) : (
                    <span>Current student is the sole resident or room is empty.</span>
                  )}
                </div>
                <span className="font-black px-2.5 py-1 rounded-xl bg-white border shadow-sm shrink-0 w-fit">
                  {selectedRoomOccupancy.count + 1} / {selectedRoomOccupancy.capacity} Total Slots
                </span>
              </div>
            )}
          </section>

          {/* Section 3 */}
          <section className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gold-700 flex items-center gap-2 border-b border-gray-100 pb-2">
              <GraduationCap className="w-4 h-4 shrink-0" /> 3. Academic Details
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="College / University *"
                name="college_name"
                value={formData.college_name}
                onChange={handleChange}
                placeholder="Enter college / university name"
                required
              />

              <Input
                label="Field of Study / Department *"
                name="department"
                type="text"
                value={formData.department}
                onChange={handleChange}
                placeholder="Type your field, e.g. B.Tech Computer, B.Pharm, BBA..."
                required
              />

              {/* Dynamic Year of Studying + Semester CGPA */}
              <div className="md:col-span-2">
                <YearAndCgpaFields
                  studyYear={formData.study_year}
                  semesterCgpas={formData.semester_cgpas}
                  onYearChange={handleStudyYearChange}
                  onCgpaChange={handleCgpaChange}
                  legacyResult={formData.semester_result}
                  theme="light"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  label="Hobby"
                  name="hobby"
                  value={formData.hobby}
                  onChange={handleChange}
                />
              </div>
            </div>
          </section>

          {/* Section 4 */}
          <section className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-gold-700 flex items-center gap-2 border-b border-gray-100 pb-2">
              <Phone className="w-4 h-4 shrink-0" /> 4. Parent Details & Friends
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Parent Name *"
                name="parent_name"
                value={formData.parent_name}
                onChange={handleChange}
                required
              />
              <Input
                label="Parent Mobile *"
                name="parent_mobile"
                type="tel"
                inputMode="tel"
                value={formData.parent_mobile}
                onChange={handleChange}
                required
              />
              <Input
                label="Hostel Friends"
                name="hostel_friends"
                value={formData.hostel_friends}
                onChange={handleChange}
              />
              <Input
                label="Non-Hostel Friends"
                name="non_hostel_friends"
                value={formData.non_hostel_friends}
                onChange={handleChange}
              />
            </div>
          </section>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-5 sm:pt-6 border-t border-gray-100">
            <Link to={`/student/${formData.id}`} className="w-full sm:w-auto">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={loading}
              icon={Edit3}
              className="w-full sm:w-auto"
            >
              Save Modifications
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
