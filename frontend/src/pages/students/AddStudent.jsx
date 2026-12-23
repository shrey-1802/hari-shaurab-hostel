import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
import { getRoomsForScope, formatRoomRangeLabel } from '../../utils/roomConfig';
import {
  cleanSemesterCgpasForYear,
  validateSemesterCgpas,
  formatSemesterResultSummary,
  composeFullName,
} from '../../utils/academicHelpers';
import { usePageTitle } from '../../utils/usePageTitle';
import { compressImageFile } from '../../utils/helpers';
import {
  ArrowLeft,
  UserPlus,
  Upload,
  Building2,
  Users,
  GraduationCap,
  Phone,
} from 'lucide-react';

import { ShareRegistrationLinkCard } from '../../components/registration/ShareRegistrationLinkCard';

export const AddStudent = () => {
  const navigate = useNavigate();
  const { addStudent, getRoomOccupancy, isRoomInScope } = useStudents();
  const { user, isMainLeader } = useAuth();
  const { showToast } = useNotifications();
  usePageTitle('Add New Student');

  const assignedFloor = isMainLeader ? 4 : (user?.floor_number || user?.assigned_floor || 4);
  const roomStart = user?.room_start;
  const roomEnd = user?.room_end;

  const [loading, setLoading] = useState(false);
  const [ambrishError, setAmbrishError] = useState('');
  const [pujaError, setPujaError] = useState('');
  const [formData, setFormData] = useState({
    full_name: '',
    first_name: '',
    middle_name: '',
    last_name: '',
    student_number: '',
    dob: '',
    student_mobile: '',
    is_son_of_ambrish: null,
    does_puja: null,
    liked_food: '',
    disliked_food: '',
    parent_name: '',
    parent_mobile: '',
    college_name: '',
    department: '',
    study_year: '',
    semester_cgpas: {},
    semester_result: '',
    hobby: '',
    hostel_friends: '',
    non_hostel_friends: '',
    floor_number: assignedFloor,
    room_number: roomStart || '',
    profile_image_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80',
  });

  // Calculate available room numbers for the active floor (incl. 4000/6000 cap 6)
  const floorRoomList = React.useMemo(() => {
    const floor = Number(formData.floor_number);
    const rooms = !isMainLeader && roomStart && roomEnd
      ? getRoomsForScope(floor, roomStart, roomEnd)
      : getRoomsForScope(floor);

    return rooms.map((roomStr) => {
      const occ = getRoomOccupancy(floor, roomStr);
      return {
        roomNumber: roomStr,
        ...occ,
      };
    });
  }, [formData.floor_number, isMainLeader, roomStart, roomEnd, getRoomOccupancy]);

  const selectedRoomOccupancy = React.useMemo(() => {
    if (!formData.room_number) return null;
    return getRoomOccupancy(formData.floor_number, formData.room_number);
  }, [formData.floor_number, formData.room_number, getRoomOccupancy]);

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
    setAmbrishError('');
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

    // 1. Validate Date of Birth (compulsory & not > current year)
    if (!formData.dob) {
      showToast('Date of Birth is compulsory.', 'error');
      return;
    }
    const dobDate = new Date(formData.dob);
    const currentYear = new Date().getFullYear();
    if (dobDate >= new Date() || dobDate.getFullYear() > currentYear) {
      showToast('Date of Birth cannot be in the future or exceed current year.', 'error');
      return;
    }

    // 2. Validate WhatsApp Number (compulsory)
    if (!formData.student_mobile || !formData.student_mobile.trim()) {
      showToast('WhatsApp Number is compulsory for student registration.', 'error');
      return;
    }

    // 3. Validate Son of Ambrish selection
    const composedName = composeFullName(
      formData.first_name,
      formData.middle_name,
      formData.last_name
    );
    if (!formData.first_name.trim() || !formData.last_name.trim()) {
      showToast('First Name and Last Name are required.', 'error');
      return;
    }

    if (typeof formData.is_son_of_ambrish !== 'boolean') {
      setAmbrishError('Please select whether the student is a Son of Ambrish.');
      showToast('Please select Yes or No for "Son of Ambrish?".', 'error');
      return;
    }

    if (typeof formData.does_puja !== 'boolean') {
      setPujaError('Please select whether the student performs Puja.');
      showToast('Please select Yes or No for "Do you perform Puja?".', 'error');
      return;
    }

    // 4. Validate Year / Semester CGPA values
    const cgpaErr = validateSemesterCgpas(formData.study_year, formData.semester_cgpas);
    if (cgpaErr) {
      showToast(cgpaErr, 'error');
      return;
    }

    // 5. Validate wing leader room range (incl. 4000/6000)
    if (!isMainLeader && roomStart && roomEnd) {
      if (!isRoomInScope(formData.room_number, roomStart, roomEnd, formData.floor_number)) {
        showToast(`Access denied: You are assigned to rooms ${formatRoomRangeLabel(formData.floor_number, roomStart, roomEnd)} only.`, 'error');
        return;
      }
    }

    // 6. Validate room capacity (6 for 4000/6000, 2 for standard rooms)
    const occ = getRoomOccupancy(formData.floor_number, formData.room_number);
    if (occ.isFull) {
      showToast(
        `Room ${formData.room_number} is already at full capacity (${occ.capacity}/${occ.capacity} students allocated). Please select another room.`,
        'error'
      );
      return;
    }

    // 7. Validate student number
    if (!formData.student_number.trim()) {
      showToast('Student Number / Enrollment ID is required.', 'error');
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

      const submitData = {
        ...formData,
        full_name: composedName,
        first_name: formData.first_name.trim(),
        middle_name: formData.middle_name.trim(),
        last_name: formData.last_name.trim(),
        study_year: formData.study_year ? Number(formData.study_year) : null,
        semester_cgpas: cleanedCgpas,
        semester_result: summaryResult,
        date_of_birth: formData.dob,
        whatsapp_number: formData.student_mobile,
      };
      const created = await addStudent(submitData);
      showToast(`${composedName} registered successfully in Room ${formData.room_number}!`, 'success');
      navigate(`/student/${created.id}`);
    } catch (error) {
      showToast(error.message || 'Error registering student. Please check fields.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 max-w-4xl mx-auto w-full min-w-0">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <Link
          to="/students"
          className="inline-flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-gray-500 hover:text-gold-600 transition-colors bg-white px-3.5 py-2.5 rounded-xl border border-gray-200 shadow-soft-sm w-fit"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          Back to Directory
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {!isMainLeader && roomStart && (
            <span className="text-[11px] sm:text-xs font-bold text-gray-600 bg-gray-100 px-3 py-1.5 rounded-full border border-gray-200">
              Assigned Rooms: {formatRoomRangeLabel(assignedFloor, roomStart, roomEnd)}
            </span>
          )}
          <span className="text-[11px] sm:text-xs font-bold text-gold-600 bg-gold-50 px-3 py-1.5 rounded-full border border-gold-200">
            Cap: 2 / Room (4000 &amp; 6000: 6)
          </span>
        </div>
      </div>

      {/* Option 1: Share Registration Link with Student */}
      <ShareRegistrationLinkCard />

      {/* Option 2: Register Student Manually */}
      <Card>
        <div className="flex items-start sm:items-center gap-3 pb-4 mb-5 sm:mb-6 border-b border-gray-100">
          <div className="w-10 h-10 rounded-2xl bg-gold-50 text-gold-600 flex items-center justify-center shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#4A4A4A] leading-snug">
              Option 2: Register Resident Profile Manually
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Direct manual student profile entry (2/room • 6 for Rooms 4000 &amp; 6000)
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 sm:space-y-8">
          {/* Photo Upload */}
          <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200/80 flex flex-col sm:flex-row items-center gap-4 sm:gap-6 text-center sm:text-left">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full p-1 bg-gradient-to-tr from-gold-400 to-amber-300 shadow-soft-sm shrink-0">
              <img
                src={formData.profile_image_url}
                alt="Profile Preview"
                className="w-full h-full rounded-full object-cover"
              />
            </div>
            <div className="space-y-2 w-full sm:w-auto">
              <h4 className="text-sm font-bold text-[#4A4A4A]">Student Profile Photo</h4>
              <p className="text-xs text-gray-500">Supports JPG, PNG with automatic circle thumbnail formatting</p>
              <label className="inline-flex items-center justify-center gap-2 text-xs font-bold bg-white text-gold-700 px-4 py-2.5 rounded-xl border border-gold-300 hover:bg-gold-50 cursor-pointer shadow-soft-sm w-full sm:w-auto">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Upload New Photo</span>
                <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
              </label>
            </div>
          </div>

          {/* Section 1: Personal & Contact */}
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
                autoComplete="given-name"
                required
              />
              <Input
                label="Middle Name"
                name="middle_name"
                value={formData.middle_name}
                onChange={handleChange}
                placeholder="Enter middle name"
                autoComplete="additional-name"
              />
              <Input
                label="Last Name *"
                name="last_name"
                value={formData.last_name}
                onChange={handleChange}
                placeholder="Enter last name"
                autoComplete="family-name"
                required
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Student Number / Enrollment ID *"
                name="student_number"
                value={formData.student_number}
                onChange={handleChange}
                placeholder="Enter enrollment / roll number"
                required
              />
              <Input
                label="Date of Birth * (DD/MM/YYYY)"
                name="dob"
                type="date"
                max={new Date().toISOString().split('T')[0]}
                value={formData.dob}
                onChange={handleChange}
                required
              />
              <div className="md:col-span-2">
                <Input
                  label="WhatsApp Number * (Compulsory)"
                  name="student_mobile"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={formData.student_mobile}
                  onChange={handleChange}
                  placeholder="+91 98765 43210"
                  required
                />
              </div>

              {/* Son of Ambrish? */}
              <div className="pt-1">
                <SonOfAmbrishField
                  value={formData.is_son_of_ambrish}
                  onChange={handleAmbrishChange}
                  required
                  theme="light"
                  error={ambrishError}
                />
              </div>

              {/* Do you perform Puja? */}
              <div className="pt-1">
                <DoesPujaField
                  value={formData.does_puja}
                  onChange={(val) => {
                    setPujaError('');
                    setFormData((prev) => ({ ...prev, does_puja: val }));
                  }}
                  required
                  theme="light"
                  error={pujaError}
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

          {/* Section 2: Room & Floor Allocation */}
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
                  className="w-full h-12 sm:h-[52px] px-3.5 sm:px-4 bg-white border border-[#DADADA] rounded-[14px] text-base sm:text-sm text-[#4A4A4A] focus:outline-none focus:border-gold-500 focus:ring-4 focus:ring-gold-100 font-medium disabled:bg-gray-50 disabled:cursor-not-allowed"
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
                  {floorRoomList.map((r) => (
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
                className={`p-3.5 rounded-2xl text-xs font-medium border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  selectedRoomOccupancy.isFull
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
                    <span>FULL ({selectedRoomOccupancy.capacity} of {selectedRoomOccupancy.capacity} students allocated). Cannot add more students.</span>
                  ) : selectedRoomOccupancy.count > 0 ? (
                    <span>
                      {selectedRoomOccupancy.count} of {selectedRoomOccupancy.capacity} slots occupied ({selectedRoomOccupancy.availableSlots} available). Roommate(s):{' '}
                      <strong>{selectedRoomOccupancy.students.map((st) => st.full_name).join(', ')}</strong>
                    </span>
                  ) : (
                    <span>Empty room ({selectedRoomOccupancy.capacity} of {selectedRoomOccupancy.capacity} slots available).</span>
                  )}
                </div>
                <span className="font-black px-2.5 py-1 rounded-xl bg-white border shadow-sm shrink-0 w-fit">
                  {selectedRoomOccupancy.count} / {selectedRoomOccupancy.capacity} Allocated
                </span>
              </div>
            )}
          </section>

          {/* Section 3: Academic Details */}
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
                  requiredYear={true}
                  theme="light"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  label="Hobby / Interests"
                  name="hobby"
                  value={formData.hobby}
                  onChange={handleChange}
                  placeholder="Type any hobby, such as Cricket, Drawing, Coding, Reading..."
                />
              </div>
            </div>
          </section>

          {/* Section 4: Parent Details & Friends */}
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
                placeholder="Father or Mother Name"
                required
              />
              <Input
                label="Parent Mobile Number *"
                name="parent_mobile"
                type="tel"
                inputMode="tel"
                value={formData.parent_mobile}
                onChange={handleChange}
                placeholder="+91 98765 11111"
                required
              />
              <Input
                label="Hostel Friends"
                name="hostel_friends"
                value={formData.hostel_friends}
                onChange={handleChange}
                placeholder="e.g. Aarav (Room 201), Rohan (Room 204)"
              />
              <Input
                label="Non-Hostel Friends"
                name="non_hostel_friends"
                value={formData.non_hostel_friends}
                onChange={handleChange}
                placeholder="e.g. Nitin, Vivek"
              />
            </div>
          </section>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-5 sm:pt-6 border-t border-gray-100">
            <Link to="/students" className="w-full sm:w-auto">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={loading}
              icon={UserPlus}
              className="w-full sm:w-auto"
            >
              Save Student Record
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
